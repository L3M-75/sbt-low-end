use std::{
    cmp::Ordering,
    collections::BTreeSet,
    fs::{self, File},
    io::{Read, Seek, SeekFrom, Write},
    path::{Component, Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering as AtomicOrdering},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use anyhow::{Context, Result, anyhow, bail, ensure};
use reqwest::{Url, blocking::Client, redirect::Policy};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};
use tempfile::NamedTempFile;
use zip::ZipArchive;

use crate::config::Config;

mod history;
mod install;
pub use history::previous_releases;

/// The build ID stamped into an installed core/launcher executable, if it
/// carries exactly one well-formed stamp. `None` for a missing, unreadable,
/// unstamped or conflicting-stamp file: callers treat that as "unknown
/// build", never as a match.
pub fn installed_build_id(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    let stamp = history::build_stamp(&bytes).ok()?;
    let id = stamp.strip_suffix(b";")?;
    String::from_utf8(id.to_vec()).ok()
}

/// The configured S.B.T GitHub repository (`owner/repo`), compiled in from
/// `sbt-release.json` / CI variables via `release_config`. Updates are
/// GitHub-only and only ever from this repository: there is no upstream
/// feed and no mirror fallback, so an update can never replace S.B.T with
/// Vodka. While unconfigured, every update entry point fails closed.
pub(crate) fn repository() -> Result<&'static str> {
    crate::release_config::github_repository().context(
        "Coming soon — updates are not configured in this S.B.T build yet, \
         because its GitHub repository has not been set.",
    )
}

pub(crate) fn api_url(repo: &str) -> String {
    format!("https://api.github.com/repos/{repo}/releases")
}

pub(crate) fn page_url(repo: &str) -> String {
    format!("https://github.com/{repo}/releases")
}

pub const ASSET_NAME: &str = "S.B.T-Setup.exe";
pub const CHECKSUMS_NAME: &str = "SHA256SUMS.txt";
pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

const MAX_RELEASE_ASSET: u64 = 256 * 1024 * 1024;
const MAX_RELEASE_MEMBER: u64 = 128 * 1024 * 1024;

/// Set by the launcher's Cancel download button. Checked before and during
/// the download and again before the file transaction starts, so cancelling
/// can never interrupt a half-installed update: once installing begins the
/// button disappears and the journal/rollback owns recovery.
static UPDATE_CANCELLED: AtomicBool = AtomicBool::new(false);

pub fn cancel_download() {
    UPDATE_CANCELLED.store(true, AtomicOrdering::SeqCst);
}

fn ensure_not_cancelled() -> Result<()> {
    ensure_not_cancelled_flag(&UPDATE_CANCELLED)
}

fn ensure_not_cancelled_flag(flag: &AtomicBool) -> Result<()> {
    ensure!(!flag.load(AtomicOrdering::SeqCst), "Update download cancelled.");
    Ok(())
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_name: String,
    pub release_url: String,
    pub notes: String,
    pub asset_url: Option<String>,
    pub asset_size: Option<u64>,
    pub checksums_url: Option<String>,
    /// Which release host this came from (always "GitHub" for S.B.T).
    pub source: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub stage: String,
    pub message: String,
    pub bytes: u64,
    pub total: Option<u64>,
}

#[derive(Deserialize)]
struct GitHubRelease {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    name: Option<String>,
    body: Option<String>,
    #[serde(default)]
    html_url: String,
    #[serde(default)]
    assets: Vec<GitHubAsset>,
}

#[derive(Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    size: u64,
}

#[derive(Clone, Debug, Eq, PartialEq)]
struct SemVer {
    major: u64,
    minor: u64,
    patch: u64,
    pre: String,
}

impl Ord for SemVer {
    fn cmp(&self, other: &Self) -> Ordering {
        (self.major, self.minor, self.patch)
            .cmp(&(other.major, other.minor, other.patch))
            .then_with(|| match (self.pre.is_empty(), other.pre.is_empty()) {
                (true, true) => Ordering::Equal,
                (true, false) => Ordering::Greater,
                (false, true) => Ordering::Less,
                (false, false) => compare_prerelease(&self.pre, &other.pre),
            })
    }
}

/// Orders two non-empty pre-release strings by SemVer 2.0.0 rule 11.4:
/// dot-separated identifiers are compared left to right, numeric identifiers
/// compare by value (so `beta.2 < beta.10`), numeric identifiers sort below
/// alphanumeric ones, alphanumeric identifiers compare in ASCII order, and
/// when one list is a prefix of the other the shorter list sorts first
/// (`alpha < alpha.1`).
fn compare_prerelease(a: &str, b: &str) -> Ordering {
    let mut left = a.split('.');
    let mut right = b.split('.');
    loop {
        match (left.next(), right.next()) {
            (None, None) => return Ordering::Equal,
            (None, Some(_)) => return Ordering::Less,
            (Some(_), None) => return Ordering::Greater,
            (Some(x), Some(y)) => {
                let ord = compare_identifier(x, y);
                if ord != Ordering::Equal {
                    return ord;
                }
            }
        }
    }
}

fn compare_identifier(a: &str, b: &str) -> Ordering {
    let numeric = |s: &str| !s.is_empty() && s.bytes().all(|c| c.is_ascii_digit());
    match (numeric(a), numeric(b)) {
        (true, true) => {
            // Compare by value without parsing, so arbitrarily long numbers
            // cannot overflow. Leading zeros are not valid SemVer, but if a
            // tag has them they are ignored for the value and only break ties,
            // which keeps `Ord` consistent with the derived `Eq`.
            let x = a.trim_start_matches('0');
            let y = b.trim_start_matches('0');
            x.len()
                .cmp(&y.len())
                .then_with(|| x.cmp(y))
                .then_with(|| a.cmp(b))
        }
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        (false, false) => a.cmp(b),
    }
}

impl PartialOrd for SemVer {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

fn parse_semver(raw: &str) -> Option<SemVer> {
    let trimmed = raw.trim();
    let stripped = trimmed
        .strip_prefix('v')
        .or_else(|| trimmed.strip_prefix('V'))
        .unwrap_or(trimmed);
    // Build metadata (`+...`) carries no precedence in SemVer, so drop it.
    let stripped = stripped.split_once('+').map_or(stripped, |(v, _)| v);
    let (core, pre) = match stripped.split_once('-') {
        Some((c, p)) => (c, p.to_owned()),
        None => (stripped, String::new()),
    };
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().unwrap_or("0").parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some(SemVer {
        major,
        minor,
        patch,
        pre,
    })
}

pub fn is_newer(current: &str, latest: &str) -> bool {
    match (parse_semver(current), parse_semver(latest)) {
        (Some(cur), Some(lat)) => lat > cur,
        _ => false,
    }
}

fn parse_checksum(contents: &str, filename: &str) -> Option<String> {
    for line in contents.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let mut parts = trimmed.split_whitespace();
        let hash = parts.next()?;
        let name = parts.next().unwrap_or("").trim_start_matches('*');
        if hash.len() == 64
            && hash.bytes().all(|b| b.is_ascii_hexdigit())
            && (name.eq_ignore_ascii_case(filename)
                || Path::new(name)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.eq_ignore_ascii_case(filename)))
        {
            return Some(hash.to_ascii_lowercase());
        }
    }
    None
}

fn allowed_update_url(url: &str) -> bool {
    match crate::release_config::github_repository() {
        Some(repo) => Url::parse(url).is_ok_and(|url| allowed_update_url_for(&url, repo)),
        None => false,
    }
}

/// A URL the updater may fetch for `repo`. Repository URLs are scoped to
/// exactly that repository's releases (API and download pages). GitHub
/// serves release assets through signed CDN redirects whose URLs cannot
/// carry the repository name; those hosts are allowed only as redirect
/// targets of a repository URL (see `allowed_redirect`), and the payload
/// is still verified against the SHA-256 checksums fetched from the
/// repository itself plus the published asset size.
fn allowed_update_url_for(url: &Url, repo: &str) -> bool {
    if url.scheme() != "https"
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
    {
        return false;
    }
    // GitHub canonicalizes owner/repo case in URLs; compare case-insensitively.
    let path = url.path().to_ascii_lowercase();
    let repo = repo.to_ascii_lowercase();
    match url.host_str() {
        Some("api.github.com") => {
            let base = format!("/repos/{repo}/releases");
            (path == base || path.starts_with(&format!("{base}/")))
                && matches!(url.query(), None | Some("per_page=100"))
        }
        Some("github.com") => {
            let base = format!("/{repo}/releases");
            url.query().is_none() && (path == base || path.starts_with(&format!("{base}/")))
        }
        Some(
            "objects.githubusercontent.com"
            | "release-assets.githubusercontent.com"
            | "uploads.github.com",
        ) => true,
        _ => false,
    }
}

fn is_repository_url(url: &Url, repo: &str) -> bool {
    matches!(url.host_str(), Some("api.github.com" | "github.com"))
        && allowed_update_url_for(url, repo)
}

fn allowed_response_url(url: &Url) -> bool {
    match crate::release_config::github_repository() {
        Some(repo) => allowed_update_url_for(url, repo),
        None => false,
    }
}

fn allowed_redirect(previous: &[Url], next: &Url) -> bool {
    match crate::release_config::github_repository() {
        Some(repo) => allowed_redirect_for(previous, next, repo),
        None => false,
    }
}

fn allowed_redirect_for(previous: &[Url], next: &Url, repo: &str) -> bool {
    // The first entry is the original request. Keep reqwest's ten-hop limit.
    // A chain must start at the configured repository (never at a CDN or a
    // foreign repository) and every hop must stay on allowed hosts.
    if previous.len() > 10 || previous.is_empty() {
        return false;
    }
    is_repository_url(&previous[0], repo)
        && previous.iter().all(|url| allowed_update_url_for(url, repo))
        && allowed_update_url_for(next, repo)
}

fn http_client(timeout: Duration) -> Result<Client> {
    Client::builder()
        .https_only(true)
        .referer(false)
        .redirect(Policy::custom(|attempt| {
            if allowed_redirect(attempt.previous(), attempt.url()) {
                attempt.follow()
            } else {
                attempt.error("Refusing unexpected or excessive release redirect")
            }
        }))
        .connect_timeout(Duration::from_secs(15))
        // reqwest 0.12's blocking builder has no read_timeout; the overall
        // timeout below bounds each request (20s check, 300s download).
        .timeout(timeout)
        .user_agent(format!("S.B.T-Launcher/{CURRENT_VERSION}"))
        .build()
        .context("Creating HTTP client for updater")
}

/// The old launcher can still be running when the new one starts. Retry
/// cleanup on the next launch, without treating arbitrary .old files as ours.
pub fn cleanup_old_launcher() {
    if let Ok(exe) = std::env::current_exe() {
        cleanup_backup(&append_suffix(&exe, ".old"));
        if let Some(dir) = exe.parent() {
            // Leftovers from before the S.B.T rename, once the renamed
            // launcher is the one running. Only stamp-verified launcher
            // images are removed; a legacy core goes only when its paired
            // S.B.T core is present beside it.
            let legacy_launcher = dir.join(crate::config::LEGACY_LAUNCHER_EXE);
            if legacy_launcher != exe {
                cleanup_backup(&legacy_launcher);
                cleanup_backup(&append_suffix(&legacy_launcher, ".old"));
            }
            let legacy_core = dir.join(crate::config::LEGACY_CORE_EXE);
            let core = dir.join(crate::config::CORE_EXE);
            if core.is_file()
                && let Ok(bytes) = fs::read(&legacy_core)
                && bytes.len() <= MAX_RELEASE_MEMBER as usize
                && history::build_stamp(&bytes).is_ok()
            {
                let _ = fs::remove_file(&legacy_core);
            }
            let _ = fs::remove_file(dir.join("VODKA-VIDEO-AUDIT.md"));
        }
    }
}

fn cleanup_backup(path: &Path) {
    if let Ok(meta) = fs::symlink_metadata(path)
        && meta.is_file()
        && meta.len() <= MAX_RELEASE_MEMBER
        && let Ok(bytes) = fs::read(path)
        && history::launcher_backup(&bytes)
    {
        let _ = fs::remove_file(path);
    }
}

fn append_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut os = path.as_os_str().to_os_string();
    os.push(suffix);
    PathBuf::from(os)
}

/// The latest S.B.T release from the configured GitHub repository.
pub fn check() -> Result<UpdateInfo> {
    history::release(repository()?, None)
}

fn emit_progress(app: &AppHandle, stage: &str, message: impl Into<String>, bytes: u64, total: Option<u64>) {
    let _ = app.emit(
        "update-progress",
        UpdateProgress {
            stage: stage.to_owned(),
            message: message.into(),
            bytes,
            total,
        },
    );
}

// Only for idempotent GETs before a response body or file transaction exists.
fn retry_interrupted_get<T, E: std::error::Error + 'static>(
    send: impl FnMut() -> Result<T, E>,
) -> Result<T, E> {
    retry_interrupted_get_with(send, std::thread::sleep)
}

fn retry_interrupted_get_with<T, E: std::error::Error + 'static>(
    mut send: impl FnMut() -> Result<T, E>,
    wait: impl FnOnce(Duration),
) -> Result<T, E> {
    use std::io::ErrorKind::{BrokenPipe, ConnectionAborted, ConnectionReset};
    let error = match send() {
        Ok(response) => return Ok(response),
        Err(error) => error,
    };
    let mut cause: &(dyn std::error::Error + 'static) = &error;
    loop {
        if let Some(io) = cause.downcast_ref::<std::io::Error>()
            && matches!(io.kind(), BrokenPipe | ConnectionAborted | ConnectionReset)
        {
            // Back off once, then leave any further failure to the source fallback.
            wait(Duration::from_millis(250));
            return send();
        }
        let Some(next) = cause.source() else {
            return Err(error);
        };
        cause = next;
    }
}

fn download_verified_installer(
    app: &AppHandle,
    client: &Client,
    info: &UpdateInfo,
    dir: &Path,
) -> Result<(tempfile::TempDir, PathBuf)> {
    ensure_not_cancelled()?;
    let asset_url = info
        .asset_url
        .as_deref()
        .with_context(|| format!("Release is missing {ASSET_NAME}"))?;
    ensure!(
        allowed_update_url(asset_url),
        "Refusing download from an unknown host"
    );

    let checksums_url = info
        .checksums_url
        .as_deref()
        .context("Release is missing SHA256SUMS.txt — cannot verify update integrity")?;
    ensure!(
        allowed_update_url(checksums_url),
        "Refusing checksums from an unknown host"
    );

    emit_progress(
        app,
        "checking",
        format!("Fetching checksums for v{}…", info.latest_version),
        0,
        info.asset_size,
    );
    let sums_resp = retry_interrupted_get(|| client.get(checksums_url).send())
        .context("Downloading SHA256SUMS.txt")?;
    ensure!(
        sums_resp.status().is_success(),
        "SHA256SUMS.txt download returned HTTP {}",
        sums_resp.status()
    );
    let sums_text = history::response_text(sums_resp, 64 * 1024).context("Reading SHA256SUMS.txt")?;
    ensure_not_cancelled()?;
    let expected_hash = parse_checksum(&sums_text, ASSET_NAME)
        .with_context(|| format!("SHA256SUMS.txt did not contain a SHA-256 entry for {ASSET_NAME}"))?;

    emit_progress(
        app,
        "downloading",
        format!("Downloading S.B.T v{}…", info.latest_version),
        0,
        info.asset_size,
    );
    let mut response = retry_interrupted_get(|| client.get(asset_url).send())
        .with_context(|| format!("Downloading {ASSET_NAME}"))?;
    ensure!(
        response.status().is_success(),
        "Update download returned HTTP {}",
        response.status()
    );
    ensure!(allowed_response_url(response.url()), "Unexpected download host");
    let total = response.content_length().or(info.asset_size);
    if let Some(len) = total {
        ensure!(len <= MAX_RELEASE_ASSET, "Update installer exceeds size limit");
    }

    // Keep the verified installer in a private temporary directory with its
    // real .exe name so Windows can execute the extract-only mode below.
    let download_dir = tempfile::Builder::new()
        .prefix(".sbt-update-")
        .tempdir_in(dir)
        .or_else(|_| tempfile::Builder::new().prefix(".sbt-update-").tempdir())
        .context("Creating temporary download directory")?;
    let installer_path = download_dir.path().join(ASSET_NAME);
    let mut temp = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&installer_path)
        .context("Creating temporary installer file")?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];
    let mut downloaded = 0u64;
    let mut last_emit = Instant::now();
    loop {
        ensure_not_cancelled()?;
        let n = response
            .read(&mut buffer)
            .context("Reading update installer")?;
        if n == 0 {
            break;
        }
        downloaded += n as u64;
        ensure!(
            downloaded <= MAX_RELEASE_ASSET,
            "Update installer exceeded size limit"
        );
        hasher.update(&buffer[..n]);
        temp.write_all(&buffer[..n])
            .context("Writing update installer")?;
        if last_emit.elapsed() >= Duration::from_millis(100) {
            emit_progress(
                app,
                "downloading",
                format!("Downloading S.B.T v{}…", info.latest_version),
                downloaded,
                total,
            );
            last_emit = Instant::now();
        }
    }
    if let Some(expected) = info.asset_size {
        ensure!(downloaded == expected, "Release size differs from the published metadata");
    }
    temp.flush().context("Flushing update installer")?;
    temp.sync_all().context("Syncing update installer")?;
    drop(temp);

    emit_progress(
        app,
        "verifying",
        "Verifying SHA-256 checksum…",
        downloaded,
        total,
    );
    ensure_not_cancelled()?;
    verify_checksum(hasher, &expected_hash)?;
    let mut header = [0u8; 2];
    File::open(&installer_path)
        .and_then(|mut file| file.read_exact(&mut header))
        .context("Reading verified update installer")?;
    ensure!(header == *b"MZ", "Downloaded update is not a Windows installer");
    Ok((download_dir, installer_path))
}

/// Strip a Windows verbatim (`\\?\`) prefix for paths handed to external
/// programs. `UpdateTarget::root()` canonicalizes the install directory,
/// which on Windows yields a verbatim path; the staging tempdir inherits
/// it. NSIS does not understand verbatim prefixes in `/D=`: it can extract
/// to a wrong location (or nowhere) while still exiting successfully in
/// silent mode, leaving the payload without `shader-replace/` and surfacing
/// as a raw "os error 3" (seen with the official v0.1.1-era installer).
/// Internal comparisons keep the canonical path; only the external
/// installer's view is de-verbatimized. UNC verbatim paths
/// (`\\?\UNC\server\share\...`) become plain UNC paths (`\\server\share\...`).
fn strip_verbatim_prefix(path: &str) -> String {
    if let Some(rest) = path.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else if let Some(rest) = path.strip_prefix(r"\\?\") {
        rest.to_owned()
    } else {
        path.to_owned()
    }
}

/// Arguments for the installer's extract-only mode. NSIS requires `/D=` to
/// be the final argument and unquoted; the updater passes it as one argv
/// entry so install paths containing spaces stay intact.
fn installer_extract_args(staging: &Path) -> Vec<std::ffi::OsString> {
    vec![
        "/S".into(),
        "/SBTEXTRACT=1".into(),
        format!("/D={}", strip_verbatim_prefix(&staging.to_string_lossy())).into(),
    ]
}

/// Top-level entry names of an extracted payload, for diagnostics. Names
/// only, never full paths, so the listing is safe to log and show.
fn payload_listing(payload: &Path) -> String {
    let mut names: Vec<String> = match fs::read_dir(payload) {
        Ok(entries) => entries
            .filter_map(|entry| entry.ok())
            .map(|entry| entry.file_name().to_string_lossy().into_owned())
            .collect(),
        Err(_) => return "(payload directory unreadable)".to_owned(),
    };
    names.sort();
    if names.is_empty() {
        "(payload directory empty)".to_owned()
    } else {
        names.join(", ")
    }
}

/// Friendly bilingual failure for an incomplete extracted payload. The old
/// behaviour surfaced a raw English OS error with a private local path in
/// the Arabic UI; this says what happened and how to recover instead. The
/// manual-download note matters because a launcher whose own updater is
/// broken cannot deliver this fix to itself.
fn incomplete_payload_error(payload: &Path) -> anyhow::Error {
    anyhow!(
        "تعذّر إكمال التحديث: حزمة التثبيت المستخرجة ناقصة (لا يوجد مجلد حزمة الشيدرات). \
         لم يتغيّر شيء في تثبيتك الحالي. حمّل S.B.T-Setup.exe يدوياً من صفحة الإصدارات \
         في مستودع S.B.T على GitHub وثبّته مرة واحدة، وبعدها تعمل التحديثات من داخل \
         اللانشر مجدداً. / Update could not finish: the extracted installer payload is \
         incomplete (shader pack folder missing). Nothing in your current install was \
         changed. Download S.B.T-Setup.exe manually from the S.B.T GitHub releases page \
         and install it once; in-launcher updates will work again afterwards. \
         Payload contents: {}",
        payload_listing(payload)
    )
}

/// Verify the extract-only payload actually contains a non-empty shader
/// pack before the inventory/journal steps consume it. NSIS silent mode can
/// report success while extracting nothing (see `strip_verbatim_prefix`),
/// so a zero exit status alone is not proof of a usable payload.
fn validate_extracted_payload(payload: &Path) -> Result<()> {
    let pack = payload.join("shader-replace");
    let has_files = fs::read_dir(&pack)
        .map(|mut entries| entries.next().is_some())
        .unwrap_or(false);
    if !pack.is_dir() || !has_files {
        eprintln!(
            "S.B.T updater: extracted payload incomplete; contents: {}",
            payload_listing(payload)
        );
        return Err(incomplete_payload_error(payload));
    }
    Ok(())
}

/// Extract the checksum-verified installer payload into a fresh staging
/// directory. Extract-only mode writes no registry entries, shortcuts or
/// uninstaller; the existing journal then applies only allowlisted files to
/// the real installation, preserving settings, saves, mods and game files.
fn extract_installer_payload(
    installer: &Path,
    dir: &Path,
) -> Result<(tempfile::TempDir, PathBuf)> {
    ensure_not_cancelled()?;
    let staging = tempfile::Builder::new()
        .prefix(".sbt-update-payload-")
        .tempdir_in(dir)
        .or_else(|_| tempfile::Builder::new().prefix(".sbt-update-payload-").tempdir())
        .context("Creating update staging directory")?;
    let payload = staging.path().join("payload");
    fs::create_dir(&payload).context("Creating update payload directory")?;
    let status = std::process::Command::new(strip_verbatim_prefix(&installer.to_string_lossy()))
        .args(installer_extract_args(&payload))
        .status()
        .context("Running verified S.B.T installer in extract-only mode")?;
    ensure!(
        status.success(),
        "S.B.T installer extract-only mode failed with {status}"
    );
    ensure_not_cancelled()?;
    validate_extracted_payload(&payload)?;
    Ok((staging, payload))
}

fn verify_checksum(hasher: Sha256, expected_hash: &str) -> Result<()> {
    let actual_hash = format!("{:x}", hasher.finalize());
    ensure!(
        actual_hash.eq_ignore_ascii_case(expected_hash),
        "SHA-256 mismatch for {ASSET_NAME}: expected {expected_hash}, got {actual_hash}"
    );
    Ok(())
}

// Restrict shader-pack extraction to an explicit safe allowlist of current and
// planned plain-text declaration extensions (never a denylist that could miss
// shell-handled formats like .msc/.sct/.msix). shader_inventory also requires
// a nonempty, matching DXIL in the same ZIP.
fn update_shader_name(name: &str) -> bool {
    let Some(ext) = crate::pcsetup::shaders::shader_extension(name) else {
        return false;
    };
    !name.bytes().any(|b| b.is_ascii_uppercase())
        && matches!(
            ext,
            "dxil"
                | "views"
                | "interface"
                | "cbvs"
                | "srvs"
                | "tsrvs"
                | "tuavs"
                | "uavs"
                | "samplers"
                | "roots"
                | "bindings"
                | "meta"
                | "manifest"
                | "json"
                | "toml"
                | "txt"
                | "cfg"
        )
}

/// Relative path allowed to be extracted from an S.B.T release archive.
/// Never touches `data/`, `cache/`, runtime DLL folders, `launcher-config.json`, or game files.
fn allowed_release_entry(raw: &str) -> Option<PathBuf> {
    let normalized = raw.replace('\\', "/");
    let trimmed = normalized.trim_start_matches("./");
    if trimmed.is_empty() || trimmed.ends_with('/') {
        return None;
    }
    let path = Path::new(trimmed);
    let mut clean = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::Normal(part) => clean.push(part),
            _ => return None,
        }
    }
    let mut iter = clean.components();
    let first = iter.next()?.as_os_str().to_str()?;
    let second = iter.next();
    match (first, second) {
        (
            "sbt.exe" | "SBT-Launcher.exe" | "vodka.exe" | "larp.exe" | "vodka-launcher.exe"
            | "LICENSE" | "README.md"
            | "README_AR.md" | "CHANGELOG.md" | "CREDITS.md" | "SUPPORT.md"
            | "PERFORMANCE.md" | "HOTKEYS.md" | "UPDATES.md" | "VODKA-VIDEO-AUDIT.md",
            None,
        ) => Some(clean),
        ("linux", Some(file))
            if iter.next().is_none()
                && matches!(file.as_os_str().to_str()?, "setup.sh" | "run.sh" | "common.sh" | "README.md") =>
        {
            Some(clean)
        }
        ("scripts", Some(file)) if file.as_os_str() == "get-runtimes.ps1" && iter.next().is_none() => Some(clean),
        ("licenses", Some(file)) if iter.next().is_none() && matches!(
            file.as_os_str().to_str()?,
            "Archivo-OFL.txt" | "D3D12MA-LICENSE.txt" | "D3D12MA-NOTICES.txt"
                | "NIS-LICENSE.txt" | "VI-Ultrawide-CREDITS.txt"
        ) => Some(clean),
        ("shader-replace", Some(file)) => {
            let name = file.as_os_str().to_str()?;
            if name == "nvidia-od" {
                let nested = iter.next()?.as_os_str().to_str()?;
                if Path::new(crate::pcsetup::SHADOW_OD).file_name()? != nested {
                    return None;
                }
            } else if !update_shader_name(name) {
                return None;
            }
            iter.next().is_none().then_some(clean)
        }
        _ => None,
    }
}

// Inspect the incoming release, never the running launcher's list: rollback
// and forward updates legitimately have different shader sets. Do not let
// the extraction allowlist silently discard a new kind of declaration.
fn shader_inventory(file: File) -> Result<BTreeSet<PathBuf>> {
    let mut archive = ZipArchive::new(file)?;
    let mut names = BTreeSet::new();
    for i in 0..archive.len() {
        let member = archive.by_index_raw(i)?;
        let name = member.name().replace('\\', "/");
        let name = name.trim_start_matches("./");
        if member.is_dir() || !name.starts_with("shader-replace/") {
            continue;
        }
        let path = allowed_release_entry(name)
            .with_context(|| format!("Unsupported shader file {name}. Extract the complete release manually."))?;
        let rel = path.strip_prefix("shader-replace")?;
        ensure!(member.size() != 0 && name == name.to_ascii_lowercase(), "Invalid shader file {name}");
        names.insert(rel.to_owned());
    }
    ensure!(!names.is_empty(), "Release is missing shader-replace");
    for name in &names {
        let dxil = Path::new(name.file_name().context("Missing shader name")?).with_extension("dxil");
        ensure!(names.contains(&dxil), "Orphaned shader file {}", name.display());
    }
    Ok(names)
}

fn shader_inventory_dir(root: &Path) -> Result<BTreeSet<PathBuf>> {
    let dir = root.join("shader-replace");
    if !dir.is_dir() {
        eprintln!(
            "S.B.T updater: shader pack missing from payload; contents: {}",
            payload_listing(root)
        );
        return Err(incomplete_payload_error(root));
    }
    let mut names = BTreeSet::new();
    let mut stack = vec![dir.clone()];
    while let Some(current) = stack.pop() {
        for entry in fs::read_dir(&current)
            .with_context(|| format!("Reading extracted shader pack {}", current.display()))?
        {
            let entry = entry?;
            let path = entry.path();
            let meta = fs::symlink_metadata(&path)?;
            ensure!(!meta.file_type().is_symlink(), "Linked shader file {}", path.display());
            if meta.is_dir() {
                stack.push(path);
                continue;
            }
            ensure!(meta.is_file(), "Invalid shader file {}", path.display());
            let rel = path.strip_prefix(root)?.to_owned();
            let rel_text = rel.to_string_lossy().replace('\\', "/");
            let allowed = allowed_release_entry(&rel_text)
                .with_context(|| format!("Unsupported shader file {rel_text}. Install the complete release manually."))?;
            let shader_rel = allowed.strip_prefix("shader-replace")?.to_owned();
            ensure!(
                meta.len() != 0 && rel_text == rel_text.to_ascii_lowercase(),
                "Invalid shader file {rel_text}"
            );
            names.insert(shader_rel);
        }
    }
    if names.is_empty() {
        return Err(incomplete_payload_error(root));
    }
    for name in &names {
        let dxil = Path::new(name.file_name().context("Missing shader name")?).with_extension("dxil");
        ensure!(names.contains(&dxil), "Orphaned shader file {}", name.display());
    }
    Ok(names)
}

// As in install::Journal, restoring must not clobber a file that arrived
// during restart. Use a rename on Windows, including on non-NTFS volumes.
fn restore_shader(saved: &Path, dest: &Path) -> Result<()> {
    #[cfg(windows)]
    {
        use windows::{Win32::Storage::FileSystem::MoveFileW, core::HSTRING};
        // SAFETY: both nul-terminated path strings live until the call returns.
        unsafe { MoveFileW(&HSTRING::from(saved.as_os_str()), &HSTRING::from(dest.as_os_str())) }?;
    }
    #[cfg(not(windows))]
    fs::hard_link(saved, dest)?;
    Ok(())
}

// The installation journal has already retired known release files. Move
// remaining pack-shaped files from other versions/forks out of the search
// path, including a no-longer-shipped -Od variant. Keep unknown user files
// recoverable. Failure here or in restart also rolls back the outer journal.
fn restart_with_clean_pack(
    root: &Path,
    incoming: &BTreeSet<PathBuf>,
    restart: impl FnOnce() -> Result<()>,
) -> Result<()> {
    let dir = root.join("shader-replace");
    let mut stale = Vec::new();
    for entry in fs::read_dir(&dir)? {
        let entry = entry?;
        let rel = PathBuf::from(entry.file_name());
        let lower = rel.to_string_lossy().to_ascii_lowercase();
        if !incoming.contains(Path::new(&lower))
            && (crate::pcsetup::release_shader_name(&lower)
                || rel.to_str().is_some_and(update_shader_name)
                || lower == ".shader-pack-version")
            && entry.file_type()?.is_file()
        {
            stale.push(rel);
        }
    }
    let od = Path::new(crate::pcsetup::SHADOW_OD);
    if !incoming.contains(od) {
        let parent = dir.join("nvidia-od");
        if parent.try_exists()? {
            let meta = fs::symlink_metadata(&parent)?;
            #[cfg(windows)]
            {
                use std::os::windows::fs::MetadataExt;
                ensure!(meta.file_attributes() & 0x400 == 0, "Linked nvidia-od directory");
            }
            ensure!(meta.is_dir(), "Invalid nvidia-od directory");
            if dir.join(od).try_exists()? && fs::symlink_metadata(dir.join(od))?.is_file() {
                stale.push(od.to_owned());
            }
        }
    }
    if stale.is_empty() {
        return restart();
    }
    let backup = tempfile::Builder::new().prefix("sbt-previous-shaders-").tempdir_in(root)?;
    if stale.iter().any(|p| p == od) {
        fs::create_dir(backup.path().join("nvidia-od"))?;
    }
    let mut moved = Vec::new();
    let result = (|| {
        for rel in &stale {
            fs::rename(dir.join(rel), backup.path().join(rel))
                .with_context(|| format!("Moving stale shader {}", rel.display()))?;
            moved.push(rel);
        }
        restart()
    })();
    if let Err(error) = result {
        let mut failed = false;
        for rel in moved.into_iter().rev() {
            let saved = backup.path().join(rel);
            // Never overwrite an intervening file during recovery.
            if restore_shader(&saved, &dir.join(rel)).is_err() {
                failed = true;
            }
        }
        if failed {
            bail!("{error:#}. Previous shaders retained in {}", backup.keep().display());
        }
        return Err(error);
    }
    let _ = backup.keep();
    Ok(())
}

#[cfg(test)]
fn apply_archive(archive_file: File, install_dir: &Path) -> Result<(Option<Vec<u8>>, bool)> {
    let package = install::unpack(archive_file, None)?;
    install::apply(package, install_dir, None, |_| Ok(()))
}

// Claim either shutdown or the file transaction under one lock. A separate
// "busy" flag checked only by CloseRequested would race a finishing download.
// The UI thread never waits while the installer is modifying/restoring files.
#[derive(Default)]
struct CloseGate(std::sync::Mutex<bool>);

impl CloseGate {
    fn busy(&self) -> bool {
        matches!(self.0.try_lock(), Err(std::sync::TryLockError::WouldBlock))
    }

    fn begin_close(&self) -> bool {
        match self.0.try_lock() {
            Ok(mut closing) => {
                *closing = true;
                true
            }
            Err(std::sync::TryLockError::WouldBlock) => false,
            Err(std::sync::TryLockError::Poisoned(_)) => true,
        }
    }

    fn begin_install(&self) -> Result<std::sync::MutexGuard<'_, bool>> {
        let closing = self.0.try_lock().map_err(|_| anyhow!("Another update is in progress"))?;
        ensure!(!*closing, "S.B.T is closing");
        Ok(closing)
    }
}

static CLOSE_GATE: CloseGate = CloseGate(std::sync::Mutex::new(false));

pub(crate) fn begin_file_transaction() -> Result<std::sync::MutexGuard<'static, bool>> {
    CLOSE_GATE.begin_install()
}

pub fn busy() -> bool {
    CLOSE_GATE.busy()
}

pub fn begin_close() -> bool {
    CLOSE_GATE.begin_close()
}

// Forward validation and portable relaunch adapted from pLexiiCoGrapher's #1394.
struct UpdateTarget<'a> {
    base: &'a Path,
    current: &'a Path,
    selected: &'a Path,
    rollback: bool,
}

impl UpdateTarget<'_> {
    fn root(&self) -> Result<PathBuf> {
        let dir = if self.rollback {
            install::rollback_root(self.base, self.current, self.selected)?
        } else {
            let exe = if self.selected.as_os_str().is_empty() {
                self.current
            } else {
                ensure!(
                    self.selected.file_name().is_some_and(|name| {
                        name.eq_ignore_ascii_case(crate::config::CORE_EXE)
                            || name.eq_ignore_ascii_case(crate::config::LEGACY_CORE_EXE)
                            || name.eq_ignore_ascii_case("larp.exe")
                    }),
                    "Select the S.B.T core executable"
                );
                crate::config::validate_path("larpExe", self.selected)?;
                self.selected
            };
            exe.parent()
                .filter(|dir| dir.is_absolute() && dir.is_dir())
                .context("Could not determine S.B.T install directory")?
                .to_owned()
        };
        Ok(dir.canonicalize()?)
    }

    fn apply(
        &self,
        original_root: &Path,
        package: install::Package,
        launch: impl FnOnce(&Path) -> Result<()>,
    ) -> Result<()> {
        // Recheck the runner and any saved rollback selection after download.
        // A junction may now resolve to a different, equally valid install.
        ensure!(
            self.root()? == original_root,
            "Could not determine S.B.T install directory"
        );
        // A different user's portable launcher can share either directory.
        // Hold both locks through replacement, restart and any rollback.
        let _installation = crate::instance::lock_install_pair(original_root, self.current)?;
        install::apply(package, original_root, Some(self.current), |target| {
            // The journal replaces this exact executable too. Relaunch it so
            // portable paths and renamed launchers retain their .old cleanup,
            // unless it still carries the pre-rename name in the install
            // folder: then the renamed launcher takes over from here.
            let legacy_name = self
                .current
                .file_name()
                .is_some_and(|n| n.eq_ignore_ascii_case(crate::config::LEGACY_LAUNCHER_EXE));
            if legacy_name && target.parent() == self.current.parent() {
                launch(target)
            } else {
                launch(self.current)
            }
        })?;
        Ok(())
    }
}

/// Copy the user's S.B.T settings aside before an update replaces program
/// files. The launcher config carries the game-folder path, language,
/// presets/profiles, theme and update preferences; `settings.ini` carries
/// the in-game settings. Neither file is replaced by the update archive
/// (see `allowed_release_entry`), and game files are never read or copied
/// here. The dated backup stays under `base/update-backups/` so the user
/// can restore manually or roll back to an earlier release.
fn backup_user_settings(base: &Path, version: &str) -> Result<PathBuf> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or_default();
    let safe_version: String = version
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') { c } else { '-' })
        .collect();
    let root = base
        .join("update-backups")
        .join(format!("{stamp}-before-v{safe_version}"));
    fs::create_dir_all(&root)
        .with_context(|| format!("Creating settings backup {}", root.display()))?;

    let copy_regular = |source: &Path, name: &str| -> Result<bool> {
        let meta = match fs::symlink_metadata(source) {
            Ok(meta) => meta,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
            Err(error) => return Err(error).with_context(|| format!("Reading {}", source.display())),
        };
        ensure!(meta.is_file(), "Refusing to back up non-file {}", source.display());
        let copied = fs::copy(source, root.join(name))
            .with_context(|| format!("Backing up {}", source.display()))?;
        ensure!(copied == meta.len(), "Settings backup copy was incomplete for {name}");
        Ok(true)
    };

    let mut copied = Vec::new();
    if copy_regular(&base.join("launcher-config.json"), "launcher-config.json")? {
        copied.push("launcher-config.json");
    }
    if let Some(config) = Config::read_saved(base)?
        && !config.paths.data_dir.as_os_str().is_empty()
        && config.paths.data_dir.is_absolute()
        && copy_regular(&crate::settings::path(&config.paths.data_dir), "settings.ini")?
    {
        copied.push("settings.ini");
    }
    fs::write(
        root.join("README.txt"),
        format!(
            "S.B.T settings backup before updating to v{version}.\n\
             Files: {}\n\
             The update does not replace these settings or your game files.\n\
             To restore manually, close S.B.T and copy a file back to its original place.\n",
            if copied.is_empty() { "none found".to_owned() } else { copied.join(", ") }
        ),
    )
    .context("Writing settings backup note")?;
    Ok(root)
}

/// Resolve the selected tag again. Only the configured S.B.T GitHub
/// repository determines what to install.
pub fn install_and_restart(app: &AppHandle, base: &Path, core_exe: &Path, version: Option<&str>) -> Result<UpdateInfo> {
    UPDATE_CANCELLED.store(false, AtomicOrdering::SeqCst);
    // Fail closed before any network or file work when unconfigured.
    repository()?;
    let info = match version {
        Some(tag) => history::rollback(tag)?,
        None => check()?,
    };
    if version.is_none() && !info.update_available {
        bail!("S.B.T v{} is already up to date", info.current_version);
    }

    let current_exe = std::env::current_exe().context("Locating current launcher executable")?;
    let target = UpdateTarget {
        base,
        current: &current_exe,
        selected: core_exe,
        rollback: version.is_some(),
    };
    let install_dir = target.root()?;

    let client = http_client(Duration::from_secs(300))?;
    let download = |info: &UpdateInfo| -> Result<(install::Package, BTreeSet<PathBuf>)> {
        let (_download_dir, installer) =
            download_verified_installer(app, &client, info, &install_dir)?;
        emit_progress(
            app,
            "verifying",
            "Extracting verified S.B.T installer…",
            info.asset_size.unwrap_or_default(),
            info.asset_size,
        );
        let (_staging_dir, payload) = extract_installer_payload(&installer, &install_dir)?;
        let shaders = shader_inventory_dir(&payload)?;
        Ok((install::unpack_directory(&payload, version)?, shaders))
    };
    let (package, shaders) = download(&info)?;
    ensure_not_cancelled()?;
    emit_progress(app, "checking", "Backing up S.B.T settings…", 0, None);
    backup_user_settings(base, &info.latest_version)
        .context("Backing up S.B.T settings before installing the update")?;
    ensure_not_cancelled()?;

    let transaction = begin_file_transaction()?;
    emit_progress(
        app,
        "installing",
        format!("Installing S.B.T v{}…", info.latest_version),
        0,
        None,
    );
    crate::save_import::before_update(base, &info.latest_version)
        .context("Backing up saves before installing the update")?;
    target.apply(&install_dir, package, |exe| {
        emit_progress(
            app,
            "restarting",
            format!("Installed v{} - restarting S.B.T...", info.latest_version),
            0,
            None,
        );
        restart_with_clean_pack(&install_dir, &shaders, || crate::instance::restart(app, exe))
    })?;
    drop(transaction);
    app.exit(0);
    Ok(info)
}

#[cfg(test)]
mod tests {
    #[test]
    fn retry_only_broken_download_connections_once() {
        use std::io::{Error, ErrorKind};
        for (kind, expected) in [
            (ErrorKind::ConnectionReset, 2),
            (ErrorKind::ConnectionAborted, 2),
            (ErrorKind::BrokenPipe, 2),
            (ErrorKind::TimedOut, 1),
            (ErrorKind::PermissionDenied, 1),
            (ErrorKind::ConnectionRefused, 1),
            (ErrorKind::UnexpectedEof, 1),
            (ErrorKind::InvalidData, 1),
        ] {
            let mut calls = 0;
            let mut waits = Vec::new();
            let result = retry_interrupted_get_with(
                || {
                    calls += 1;
                    Err::<(), _>(Error::from(kind))
                },
                |delay| waits.push(delay),
            );
            assert_eq!(result.unwrap_err().kind(), kind);
            assert_eq!(calls, expected);
            assert_eq!(waits, vec![Duration::from_millis(250); expected - 1]);
        }
    }

    #[test]
    fn interrupted_get_returns_the_second_result_without_retrying_again() {
        use std::io::{Error, ErrorKind};
        for second in [Ok(42), Err(ErrorKind::BrokenPipe)] {
            let mut attempts = [Err(ErrorKind::ConnectionReset), second].into_iter();
            let result = retry_interrupted_get_with(
                || attempts.next().unwrap().map_err(Error::from),
                |_| {},
            );
            assert_eq!(result.map_err(|e| e.kind()), second);
            assert_eq!(attempts.len(), 0);
        }
        // HTTP errors arrive as responses. Status and body handling stay outside the retry.
        for status in [200, 403, 503] {
            let response = retry_interrupted_get_with(
                || Ok::<_, Error>(status),
                |_| panic!("unexpected backoff"),
            );
            assert_eq!(response.unwrap(), status);
        }
    }

    #[test]
    fn retry_finds_a_broken_connection_below_wrapping_errors() {
        // reqwest reports a reset as its own error with the io::Error further down the
        // source chain (reqwest -> hyper -> io), so only walking the chain finds it.
        #[derive(Debug)]
        struct Wrapped(Box<dyn std::error::Error + 'static>);
        impl std::fmt::Display for Wrapped {
            fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
                f.write_str("error sending request")
            }
        }
        impl std::error::Error for Wrapped {
            fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
                Some(self.0.as_ref())
            }
        }
        use std::io::{Error, ErrorKind};
        let nested = |kind| Wrapped(Box::new(Wrapped(Box::new(Error::from(kind)))));
        for (kind, expected) in [(ErrorKind::ConnectionReset, 2), (ErrorKind::TimedOut, 1)] {
            let mut calls = 0;
            let result = retry_interrupted_get(|| {
                calls += 1;
                Err::<(), _>(nested(kind))
            });
            assert!(result.is_err());
            assert_eq!(calls, expected, "{kind:?}");
        }
    }

    #[test]
    fn cleanup_leaves_unrelated_backups_and_runners_untouched() {
        let folder = tempfile::tempdir().unwrap();
        let old = folder.path().join("vodka-launcher.exe.old");
        let runner = b"MZ...VODKA-BUILD-ID:123456789abc-20261212000000;";
        for data in [b"manual backup".as_slice(), runner.as_slice()] {
            fs::write(&old, data).unwrap();
            cleanup_backup(&old);
            assert_eq!(fs::read(&old).unwrap(), data);
        }
        fs::write(&old, [runner.as_slice(), b"launcher-config.json"].concat()).unwrap();
        cleanup_backup(&old);
        assert!(!old.exists());
    }

    #[test]
    fn closing_during_a_download_prevents_late_installation() {
        let gate = CloseGate::default();
        assert!(gate.begin_close());
        assert!(gate.begin_install().is_err());
    }

    #[test]
    fn non_latching_busy_check_leaves_updates_available_after_cancelled_close() {
        let gate = CloseGate::default();
        assert!(!gate.busy());
        // Simulates CloseRequested checking busy() before JS vetoes and flush fails:
        // subsequent file transactions (update/save import) must still succeed.
        let guard = gate.begin_install().unwrap();
        assert!(gate.busy());
        drop(guard);
        assert!(!gate.busy());
        assert!(gate.begin_close());
    }

    #[test]
    fn close_is_blocked_through_install_and_restore_but_released_on_error() {
        let gate = CloseGate::default();
        let failed = (|| -> Result<()> {
            let _guard = gate.begin_install()?;
            assert!(!gate.begin_close());
            assert!(gate.begin_install().is_err());
            assert!(!gate.begin_close());
            bail!("install failure")
        })();
        assert!(failed.is_err());
        assert!(gate.begin_close());
    }

    #[test]
    fn portable_zip_only_updates_known_linux_helpers() {
        for name in ["setup.sh", "run.sh", "common.sh", "README.md"] {
            assert!(super::allowed_release_entry(&format!("linux/{name}")).is_some());
        }
        for path in ["linux/build.sh", "linux/local.env", "linux/run.sh/extra", "linux/../run.sh"] {
            assert!(super::allowed_release_entry(path).is_none());
        }
    }

    #[test]
    fn release_allowlist_accepts_only_named_licenses_in_the_licenses_folder() {
        for name in ["Archivo-OFL.txt", "NIS-LICENSE.txt"] {
            assert!(allowed_release_entry(&format!("licenses/{name}")).is_some());
            assert!(allowed_release_entry(&format!("licenses/{name}.bak")).is_none());
            assert!(allowed_release_entry(&format!("licenses/extra/{name}")).is_none());
            assert!(allowed_release_entry(name).is_none());
        }
        assert!(allowed_release_entry("licenses/unknown.txt").is_none());
    }

    #[test]
    fn release_allowlist_excludes_win32_aliases() {
        for path in [
            "vodka.exe.",
            "vodka-launcher.exe ",
            "scripts/get-runtimes.ps1:stream",
            "scripts./get-runtimes.ps1",
            "scripts/get-runtimes.ps1.",
            "scripts/NUL",
            "licenses/CONOUT$",
            "scripts/COM1.txt",
            "scripts/.. /vodka.exe",
            "shader-replace/0123456789abcdef.pixel.dxil ",
            "shader-replace/LPT9.dxil",
            "shader-replace/0123456789abcdef.pixel.dxil::$DATA",
            "shader-replace/nvidia-od./191ecaed66eea3b1.compute.dxil",
        ] {
            assert!(allowed_release_entry(path).is_none(), "{path:?}");
        }
        assert!(allowed_release_entry(r".\scripts\get-runtimes.ps1").is_some());
    }

    use super::*;
    use zip::write::SimpleFileOptions;

    fn update_package() -> install::Package {
        let mut zip = zip::ZipWriter::new(tempfile::tempfile().unwrap());
        for name in ["vodka.exe", "vodka-launcher.exe"] {
            zip.start_file(name, SimpleFileOptions::default()).unwrap();
            zip.write_all(b"replacement").unwrap();
        }
        install::unpack(zip.finish().unwrap(), None).unwrap()
    }

    #[test]
    fn update_target_rejects_invalid_or_changed_runners_before_writes() {
        let dir = tempfile::tempdir().unwrap();
        let base = dir.path();
        let current = base.join("launcher.exe");
        let runner = base.join("vodka.exe");
        let other = base.join("other");
        fs::create_dir(&other).unwrap();
        fs::write(&current, b"launcher").unwrap();
        fs::write(&runner, b"original").unwrap();
        fs::write(other.join("game.exe"), b"unrelated").unwrap();
        let target = UpdateTarget { base, current: &current, selected: &runner, rollback: false };
        for path in [
            other.clone(),
            other.join("game.exe"),
            other.join("larp.exe"),
            "vodka.exe".into(),
        ] {
            assert!(UpdateTarget { selected: &path, ..target }.root().is_err());
        }
        let root = target.root().unwrap();
        assert_eq!(root, base.canonicalize().unwrap());
        // A valid runner in a different directory cannot authorize the original destination.
        let changed = other.join("vodka.exe");
        fs::write(&changed, b"other").unwrap();
        let redirected = UpdateTarget { selected: &changed, ..target };
        assert!(redirected.apply(&root, update_package(), |_| panic!()).is_err());
        // Even an unchanged directory loses rollback authorization if the
        // saved external selection disappears while downloading.
        let config = base.join("launcher-config.json");
        let saved = serde_json::json!({"paths": {"larpExe": changed}});
        fs::write(&config, saved.to_string()).unwrap();
        let rollback = UpdateTarget { rollback: true, ..redirected };
        let external = rollback.root().unwrap();
        fs::remove_file(&config).unwrap();
        assert!(rollback.apply(&external, update_package(), |_| panic!()).is_err());
        assert_eq!(fs::read(&changed).unwrap(), b"other");
        assert_eq!(fs::read(&runner).unwrap(), b"original");
        fs::remove_file(&runner).unwrap();
        assert!(target.apply(&root, update_package(), |_| panic!()).is_err());
        assert!(!runner.exists());
        fs::create_dir(&runner).unwrap();
        assert!(target.root().is_err());
        assert_eq!(fs::read(&current).unwrap(), b"launcher");
        assert!(!base.join("vodka-launcher.exe").exists());
    }

    #[test]
    fn shared_install_cannot_be_replaced_while_either_directory_is_in_use() {
        let dir = tempfile::tempdir().unwrap();
        let base = dir.path();
        let current = base.join("launcher.exe");
        let runtime = base.join("runtime");
        fs::create_dir(&runtime).unwrap();
        let core = runtime.join("vodka.exe");
        fs::write(&current, b"launcher").unwrap();
        fs::write(&core, b"core").unwrap();
        let target = UpdateTarget { base, current: &current, selected: &core, rollback: false };
        let root = target.root().unwrap();
        for busy in [base, runtime.as_path()] {
            let _playing = crate::instance::lock_install(busy).unwrap();
            let error = target.apply(&root, update_package(), |_| panic!("restarted")).unwrap_err();
            assert!(error.to_string().contains("already in use"));
            assert_eq!(fs::read(&current).unwrap(), b"launcher");
            assert_eq!(fs::read(&core).unwrap(), b"core");
        }
        target.apply(&root, update_package(), |_| {
            assert!(crate::instance::lock_install(base).is_err());
            assert!(crate::instance::lock_install(&runtime).is_err());
            Ok(())
        }).unwrap();
        assert!(crate::instance::lock_install(&runtime).is_ok());
    }

    #[test]
    fn update_target_empty_selection_keeps_renamed_launcher_on_update_and_rollback() {
        for rollback in [false, true] {
            let dir = tempfile::tempdir().unwrap();
            let base = dir.path();
            let current = base.join("renamed.exe");
            fs::write(&current, b"launcher").unwrap();
            if rollback {
                fs::write(base.join("vodka.exe"), b"original").unwrap();
            }
            let target = UpdateTarget { base, current: &current, selected: Path::new(""), rollback };
            let root = target.root().unwrap();
            target.apply(&root, update_package(), |exe| {
                assert_eq!(exe, current);
                assert_eq!(fs::read(append_suffix(exe, ".old")).unwrap(), b"launcher");
                assert_eq!(fs::read(exe).unwrap(), b"replacement");
                Ok(())
            }).unwrap();
            assert_eq!(fs::read(base.join("sbt.exe")).unwrap(), b"replacement");
            assert_eq!(
                fs::read(base.join(crate::config::LAUNCHER_EXE)).unwrap(),
                b"replacement"
            );
            // The pre-rename core is retired, not left beside the new one.
            assert!(!base.join("vodka.exe").exists());
            assert!(!base.join("launcher-config.json").exists());
        }
    }

    #[test]
    fn update_target_portable_restart_leaves_legacy_config_to_bootstrap() {
        for saved in [false, true] {
            let dir = tempfile::tempdir().unwrap();
            let base = dir.path();
            let current = base.join("portable.exe");
            let config = base.join("launcher-config.json");
            let runner = base.join("separate/larp.exe");
            let core = runner.with_file_name("sbt.exe");
            let launcher = runner.with_file_name(crate::config::LAUNCHER_EXE);
            fs::create_dir(base.join("separate")).unwrap();
            fs::write(&runner, b"legacy").unwrap();
            fs::write(&current, b"portable").unwrap();
            fs::write(&launcher, b"old launcher").unwrap();
            fs::write(runner.with_file_name("vodka.exe"), b"old core").unwrap();
            let mut before = b"\xef\xbb\xbf".to_vec();
            serde_json::to_writer(&mut before, &serde_json::json!({
                "paths": {"larpExe": runner}, "futureSetting": true
            })).unwrap();
            if saved {
                fs::write(&config, &before).unwrap();
            }
            let unchanged = || {
                if saved {
                    assert_eq!(fs::read(&config).unwrap(), before);
                } else {
                    assert!(!config.try_exists().unwrap());
                }
            };
            let target = UpdateTarget { base, current: &current, selected: &runner, rollback: false };
            let root = target.root().unwrap();
            let restart = |exe: &Path| {
                assert_eq!(exe, current);
                assert_eq!(fs::read(exe).unwrap(), b"replacement");
                assert_eq!(fs::read(&core).unwrap(), b"replacement");
                unchanged();
                bail!("synthetic launch failure")
            };
            let error = target.apply(&root, update_package(), restart).unwrap_err();
            assert_eq!(error.to_string(), "synthetic launch failure");
            unchanged();
            assert!(!core.exists());
            assert_eq!(fs::read(&runner).unwrap(), b"legacy");
            assert_eq!(fs::read(&current).unwrap(), b"portable");
            assert_eq!(fs::read(&launcher).unwrap(), b"old launcher");
            assert!(!append_suffix(&current, ".old").exists());
            target.apply(&root, update_package(), |exe| {
                assert_eq!(exe, current);
                Ok(())
            }).unwrap();
            unchanged();
        }
    }

    #[test]
    fn semver_ordering_handles_v_prefix_and_prereleases() {
        assert!(is_newer("0.1.1", "0.2.0"));
        assert!(is_newer("0.1.1", "v0.2.0"));
        assert!(is_newer("0.2.9", "0.2.10"));
        assert!(is_newer("0.2.0-beta.1", "0.2.0"));
        assert!(!is_newer("0.2.0", "0.2.0"));
        assert!(!is_newer("0.2.0", "0.1.9"));
        assert!(!is_newer("0.2.0", "0.2.0-rc.1"));
        assert!(!is_newer("0.2.0", "not-a-version"));
    }

    #[test]
    fn prerelease_numbers_compare_by_value() {
        assert!(is_newer("0.6.0-beta.2", "0.6.0-beta.10"));
        assert!(!is_newer("0.6.0-beta.10", "0.6.0-beta.2"));
        assert!(is_newer("0.6.0-rc.9", "0.6.0-rc.11"));
        assert!(is_newer("1.0.0-1", "1.0.0-2"));
        assert!(is_newer("1.0.0-9", "1.0.0-10"));
        assert!(!is_newer("0.6.0-beta.10", "0.6.0-beta.10"));
        // Longer than u64 can hold: still compared by value, no overflow.
        assert!(is_newer(
            "1.0.0-alpha.99999999999999999999998",
            "1.0.0-alpha.99999999999999999999999"
        ));
    }

    #[test]
    fn prerelease_ordering_follows_semver_spec_example() {
        // The precedence chain from SemVer 2.0.0, section 11.4.
        let chain = [
            "1.0.0-alpha",
            "1.0.0-alpha.1",
            "1.0.0-alpha.beta",
            "1.0.0-beta",
            "1.0.0-beta.2",
            "1.0.0-beta.11",
            "1.0.0-rc.1",
            "1.0.0",
        ];
        for (i, older) in chain.iter().enumerate() {
            for newer in &chain[i + 1..] {
                assert!(
                    is_newer(older, newer),
                    "{newer} should be newer than {older}"
                );
                assert!(
                    !is_newer(newer, older),
                    "{older} should not be newer than {newer}"
                );
            }
        }
    }

    #[test]
    fn build_metadata_is_ignored_for_ordering() {
        assert!(!is_newer("0.6.0", "0.6.0+build.5"));
        assert!(!is_newer("0.6.0+build.5", "0.6.0"));
        assert!(is_newer("0.6.0-beta.2+abc", "0.6.0-beta.10+abc"));
        assert!(is_newer("0.5.5+win64", "v0.6.0"));
    }

    #[test]
    fn parses_sha256sums_lines() {
        let hash = "6d8e088e9e26c112fccf49f4655b974637f537947412da59fe8942ec71a720ae";
        let text = format!("# release sums\n{hash}  {ASSET_NAME}\n");
        assert_eq!(parse_checksum(&text, ASSET_NAME).as_deref(), Some(hash));
        let star = format!("{} *dist/{ASSET_NAME}\n", hash.to_uppercase());
        assert_eq!(parse_checksum(&star, ASSET_NAME).as_deref(), Some(hash));
        assert_eq!(parse_checksum(&format!("badhash  {ASSET_NAME}"), ASSET_NAME), None);
    }

    #[test]
    fn incomplete_release_does_not_touch_installed_files() {
        for (core, launcher) in [
            (None, Some("launcher")),
            (Some(""), Some("launcher")),
            (Some("new"), Some("")),
            (Some("new"), None),
        ] {
            let dir = tempfile::tempdir().unwrap();
            let exe = dir.path().join("vodka.exe");
            let readme = dir.path().join("README.md");
            fs::write(&exe, b"installed").unwrap();
            fs::write(&readme, b"original").unwrap();
            let zip = tempfile::tempfile().unwrap();
            let mut writer = zip::ZipWriter::new(zip);
            let options = SimpleFileOptions::default();
            writer.start_file("README.md", options).unwrap();
            writer.write_all(b"update").unwrap();
            if let Some(bytes) = launcher {
                writer.start_file("vodka-launcher.exe", options).unwrap();
                writer.write_all(bytes.as_bytes()).unwrap();
            }
            if let Some(bytes) = core {
                writer.start_file("vodka.exe", options).unwrap();
                writer.write_all(bytes.as_bytes()).unwrap();
            }
            assert!(apply_archive(writer.finish().unwrap(), dir.path()).is_err());
            assert_eq!(fs::read(&exe).unwrap(), b"installed");
            assert_eq!(fs::read(&readme).unwrap(), b"original");
        }
    }

    #[test]
    fn corrupt_late_zip_member_leaves_the_installed_release_untouched() {
        let dir = tempfile::tempdir().unwrap();
        let core = dir.path().join("vodka.exe");
        fs::write(&core, b"installed").unwrap();
        let mut writer = zip::ZipWriter::new(tempfile::tempfile().unwrap());
        let options =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
        for name in [
            "vodka.exe",
            "vodka-launcher.exe",
            "scripts/get-runtimes.ps1",
        ] {
            writer.start_file(name, options).unwrap();
            writer.write_all(b"complete").unwrap();
        }
        let mut zip = ZipArchive::new(writer.finish().unwrap()).unwrap();
        let offset = zip.by_index(2).unwrap().data_start();
        let mut file = zip.into_inner();
        file.seek(SeekFrom::Start(offset)).unwrap();
        file.write_all(b"partial").unwrap();
        let err = apply_archive(file, dir.path()).unwrap_err();
        assert!(err.to_string().contains("get-runtimes.ps1"));
        assert_eq!(fs::read(core).unwrap(), b"installed");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn legacy_core_archive_still_installs() {
        // A core-only archive is incomplete and rejected; a paired legacy
        // archive installs under the canonical S.B.T names.
        let dir = tempfile::tempdir().unwrap();
        let mut writer = zip::ZipWriter::new(tempfile::tempfile().unwrap());
        writer.start_file("larp.exe", SimpleFileOptions::default()).unwrap();
        writer.write_all(b"legacy").unwrap();
        assert!(apply_archive(writer.finish().unwrap(), dir.path()).is_err());
        assert!(!dir.path().join("sbt.exe").exists());

        let mut writer = zip::ZipWriter::new(tempfile::tempfile().unwrap());
        writer.start_file("larp.exe", SimpleFileOptions::default()).unwrap();
        writer.write_all(b"legacy").unwrap();
        writer
            .start_file("vodka-launcher.exe", SimpleFileOptions::default())
            .unwrap();
        writer.write_all(b"launcher").unwrap();
        let (launcher, migrated) = apply_archive(writer.finish().unwrap(), dir.path()).unwrap();
        assert_eq!(launcher.as_deref(), Some(b"launcher".as_slice()));
        assert!(migrated);
        assert_eq!(fs::read(dir.path().join("sbt.exe")).unwrap(), b"legacy");
    }

    #[test]
    fn incoming_inventory_rejects_orphaned_empty_and_unsupported_shader_members() {
        let inventory = |names: &[&str], bytes: &[u8]| {
            let mut zip = zip::ZipWriter::new(tempfile::tempfile().unwrap());
            for name in names {
                zip.start_file(format!("shader-replace/{name}"), SimpleFileOptions::default()).unwrap();
                zip.write_all(bytes).unwrap();
            }
            shader_inventory(zip.finish().unwrap())
        };
        let shader = "191ecaed66eea3b1.compute.dxil";
        let sidecar = "191ecaed66eea3b1.compute.views";
        let od = crate::pcsetup::SHADOW_OD;
        assert!(inventory(&[], b"").is_err());
        assert!(inventory(&[shader], b"").is_err());
        assert!(inventory(&[sidecar], b"view").is_err());
        assert!(inventory(&[od], b"guard").is_err());
        assert!(inventory(&[shader, "191ecaed66eea3b1.compute.new"], b"data").is_err());
        let future = "191ecaed66eea3b1.compute.samplers";
        assert!(inventory(&[future], b"data").is_err());
        assert!(inventory(&[shader, "191ecaed66eea3b1.pixel.meta"], b"data").is_err());
        assert_eq!(inventory(&[shader, future], b"data").unwrap().len(), 2);
        assert_eq!(inventory(&[od, sidecar, shader], b"data").unwrap().len(), 3);
    }

    #[test]
    fn future_sidecars_keep_the_strict_audit_and_reject_unsafe_names() {
        assert!(!crate::pcsetup::release_shader_name("0123456789abcdef.compute.meta"));
        for ext in [
            "bak", "tmp", "old", "new", "exe", "dll", "bat", "cmd", "lnk", "vbs", "scr",
            "com", "msi", "pif", "reg", "sh", "py", "js", "ps1", "hlsl", "dxil.bak",
            "a", "abcdefghijklm", "meta2", "Meta", "meta ", "meta::$DATA", "méta",
        ] {
            let path = format!("shader-replace/0123456789abcdef.compute.{ext}");
            assert!(allowed_release_entry(&path).is_none(), "{path}");
        }
        for name in [
            "0123456789ABCDEF.compute.meta", "0123456789abcdef.unknown.meta",
            "custom.compute.meta", "../0123456789abcdef.compute.meta",
            "nvidia-od/0123456789abcdef.compute.meta",
        ] {
            assert!(allowed_release_entry(&format!("shader-replace/{name}")).is_none(), "{name}");
        }
    }

    #[test]
    fn future_sidecars_install_roll_back_and_retire_with_the_incoming_pack() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let current = root.join("vodka-launcher.exe");
        fs::write(&current, b"launcher").unwrap();
        let shader = "shader-replace/0123456789abcdef.compute.dxil";
        let sidecar = "shader-replace/0123456789abcdef.compute.meta";
        let apply = |include: bool, fail: bool| {
            let mut zip = zip::ZipWriter::new(tempfile::tempfile().unwrap());
            for name in ["vodka-launcher.exe", "vodka.exe", shader]
                .into_iter()
                .chain(include.then_some(sidecar))
            {
                zip.start_file(name, SimpleFileOptions::default()).unwrap();
                zip.write_all(name.as_bytes()).unwrap();
            }
            let file = zip.finish().unwrap();
            let inventory = shader_inventory(file.try_clone().unwrap()).unwrap();
            let package = install::unpack(file, None).unwrap();
            install::apply(package, root, Some(&current), |_| {
                restart_with_clean_pack(root, &inventory, || {
                    assert_eq!(root.join(sidecar).exists(), include);
                    ensure!(!fail, "restart failed");
                    Ok(())
                })
            })
        };
        assert!(apply(true, true).unwrap_err().to_string().contains("restart failed"));
        assert!(!root.join(sidecar).exists());
        apply(true, false).unwrap();
        assert_eq!(fs::read(root.join(sidecar)).unwrap(), sidecar.as_bytes());
        fs::remove_file(append_suffix(&current, ".old")).unwrap();
        assert!(apply(false, true).unwrap_err().to_string().contains("restart failed"));
        assert_eq!(fs::read(root.join(sidecar)).unwrap(), sidecar.as_bytes());
        apply(false, false).unwrap();
        assert!(!root.join(sidecar).exists());
        assert!(root.join(shader).is_file());
    }

    #[test]
    fn restart_failure_restores_mixed_pack_then_retry_quarantines_only_stale_members() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let dir = root.join("shader-replace");
        fs::create_dir_all(dir.join("nvidia-od")).unwrap();
        let stale = [
            "0123456789abcdef.pixel.dxil",
            "0123456789abcdef.pixel.views",
            "2dc364df5d3278b8.compute.srvs",
            crate::pcsetup::SHADOW_OD,
            ".shader-pack-version",
        ];
        let current = root.join("vodka-launcher.exe");
        let new = "2dc364df5d3278b8.compute.dxil";
        for name in stale.into_iter().chain([new, "custom.dxil", "notes.txt"]) {
            fs::write(dir.join(name), name).unwrap();
        }
        fs::write(&current, b"original launcher").unwrap();
        fs::write(root.join("vodka.exe"), b"original core").unwrap();
        let attempt = |fail: bool| {
            let mut zip = zip::ZipWriter::new(tempfile::tempfile().unwrap());
            for name in ["vodka-launcher.exe", "vodka.exe", &format!("shader-replace/{new}")] {
                zip.start_file(name, SimpleFileOptions::default()).unwrap();
                zip.write_all(b"new").unwrap();
            }
            let file = zip.finish().unwrap();
            let inventory = shader_inventory(file.try_clone().unwrap()).unwrap();
            let package = install::unpack(file, None).unwrap();
            install::apply(package, root, Some(&current), |_| {
                restart_with_clean_pack(root, &inventory, || {
                    assert_eq!(fs::read(dir.join(new))?, b"new");
                    assert!(stale.iter().all(|name| !dir.join(name).exists()));
                    ensure!(!fail, "restart failed");
                    Ok(())
                })
            })
        };
        assert!(attempt(true).unwrap_err().to_string().contains("restart failed"));
        for name in stale.into_iter().chain([new]) {
            assert_eq!(fs::read(dir.join(name)).unwrap(), name.as_bytes());
        }
        assert_eq!(fs::read(root.join("vodka.exe")).unwrap(), b"original core");
        attempt(false).unwrap();
        assert!(stale.iter().all(|name| !dir.join(name).exists()));
        for name in ["custom.dxil", "notes.txt"] {
            assert_eq!(fs::read(dir.join(name)).unwrap(), name.as_bytes());
        }
        let backup = fs::read_dir(root).unwrap().flatten().find(|e| {
            e.file_name().to_string_lossy().starts_with("sbt-previous-shaders-")
        }).unwrap();
        assert_eq!(fs::read(backup.path().join(stale[0])).unwrap(), stale[0].as_bytes());
    }

    #[test]
    fn promoted_sidecars_install_restore_on_failure_and_retire_on_downgrade() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let stem = "shader-replace/2dc364df5d3278b8.compute";
        let sidecars = ["cbvs", "srvs", "tsrvs", "tuavs"].map(|ext| format!("{stem}.{ext}"));
        let package = |promoted: bool| {
            let mut zip = zip::ZipWriter::new(tempfile::tempfile().unwrap());
            let mut add = |name: &str| {
                zip.start_file(name, SimpleFileOptions::default()).unwrap();
                zip.write_all(name.as_bytes()).unwrap();
            };
            add("vodka.exe");
            add("vodka-launcher.exe");
            add(&format!("{stem}.dxil"));
            if promoted {
                for name in &sidecars {
                    assert!(allowed_release_entry(name).is_some());
                    assert!(allowed_release_entry(&format!("{name}.bak")).is_none());
                    add(name);
                }
            }
            install::unpack(zip.finish().unwrap(), None).unwrap()
        };
        install::apply(package(true), root, None, |_| Ok(())).unwrap();
        for name in &sidecars {
            assert_eq!(fs::read(root.join(name)).unwrap(), name.as_bytes());
        }
        let current = root.join("vodka-launcher.exe");
        fs::write(&current, b"running launcher").unwrap();
        let failed = install::apply(package(false), root, Some(&current), |_| {
            assert!(sidecars.iter().all(|name| !root.join(name).exists()));
            anyhow::bail!("restart failed")
        });
        assert!(failed.unwrap_err().to_string().contains("restart failed"));
        for name in &sidecars {
            assert_eq!(fs::read(root.join(name)).unwrap(), name.as_bytes());
        }
        install::apply(package(false), root, None, |_| Ok(())).unwrap();
        assert!(sidecars.iter().all(|name| !root.join(name).exists()));
        assert!(root.join(format!("{stem}.dxil")).is_file());
    }

    #[test]
    fn archive_extraction_updates_release_files_and_preserves_user_data() {
        let dir = tempfile::tempdir().unwrap();
        let shaders = dir.path().join("shader-replace");
        fs::create_dir(&shaders).unwrap();
        let retired = ["adc5c689b0552cc2.mesh.dxil", "adc5c689b0552cc2.mesh.views", "adc5c689b0552cc2.mesh.interface"];
        let custom = ["notes.txt", "custom.dxil", "0123456789abcdef.pixel.dxil.bak", "not-a-valid-hash.pixel.dxil"];
        for name in retired.into_iter().chain(custom) {
            fs::write(shaders.join(name), b"old").unwrap();
        }
        let data_dir = dir.path().join("data");
        fs::create_dir_all(&data_dir).unwrap();
        let save_file = data_dir.join("settings.ini");
        fs::write(&save_file, b"heat_haze=off\n").unwrap();

        let zip_path = dir.path().join("release.zip");
        {
            let f = File::create(&zip_path).unwrap();
            let mut zw = zip::ZipWriter::new(f);
            let opts = SimpleFileOptions::default();
            zw.start_file("vodka.exe", opts).unwrap();
            zw.write_all(b"NEW-VODKA-CORE").unwrap();
            zw.start_file("vodka-launcher.exe", opts).unwrap();
            zw.write_all(b"NEW-LAUNCHER").unwrap();
            zw.start_file("shader-replace/0123456789abcdef.pixel.dxil", opts)
                .unwrap();
            zw.write_all(b"SHADER").unwrap();
            // Disallowed entries (traversal and user data) must be ignored.
            zw.start_file("../escape.txt", opts).unwrap();
            zw.write_all(b"NOPE").unwrap();
            zw.start_file("data/settings.ini", opts).unwrap();
            zw.write_all(b"OVERWRITE").unwrap();
            zw.finish().unwrap();
        }

        let (launcher, installed_vodka) =
            apply_archive(File::open(&zip_path).unwrap(), dir.path()).unwrap();
        assert!(installed_vodka);
        assert_eq!(launcher.as_deref(), Some(b"NEW-LAUNCHER".as_slice()));
        assert_eq!(fs::read(dir.path().join("sbt.exe")).unwrap(), b"NEW-VODKA-CORE");
        assert!(!dir.path().join("vodka.exe").exists());
        assert_eq!(
            fs::read(dir.path().join("shader-replace/0123456789abcdef.pixel.dxil")).unwrap(),
            b"SHADER"
        );
        // User data untouched!
        for name in custom {
            assert_eq!(fs::read(shaders.join(name)).unwrap(), b"old", "{name}");
        }
        for name in retired {
            assert!(!shaders.join(name).exists(), "{name}");
        }
        assert_eq!(fs::read(&save_file).unwrap(), b"heat_haze=off\n");
        assert!(!dir.path().parent().unwrap().join("escape.txt").exists());
    }

    const REPO: &str = "owner/sbt-low-end";

    fn url(value: &str) -> Url {
        Url::parse(value).unwrap()
    }

    #[test]
    fn update_urls_are_scoped_to_the_configured_repository() {
        for good in [
            "https://api.github.com/repos/owner/sbt-low-end/releases/latest",
            "https://api.github.com/repos/owner/sbt-low-end/releases?per_page=100",
            "https://api.github.com/repos/owner/sbt-low-end/releases/tags/v0.2.0",
            "https://github.com/owner/sbt-low-end/releases",
            "https://github.com/owner/sbt-low-end/releases/tag/v0.2.0",
            "https://github.com/owner/sbt-low-end/releases/download/v0.2.0/S.B.T-Setup.exe",
            "https://github.com/Owner/SBT-Low-End/releases/download/v0.2.0/SHA256SUMS.txt",
        ] {
            assert!(allowed_update_url_for(&url(good), REPO), "{good}");
        }
        for bad in [
            // Upstream and mirror destinations can never serve an S.B.T update.
            "https://github.com/skuza-oss/vodka/releases/download/v0.8.1/vodka-win64.zip",
            "https://api.github.com/repos/skuza-oss/vodka/releases/latest",
            "https://git.gtahub.st/skuza/vodka/releases/download/v0.8.1/vodka-win64.zip",
            "https://lucia.st/git/skuza/vodka/v0.8.1/1/vodka-win64.zip",
            // Other repositories, other paths, and lookalike hosts.
            "https://github.com/other/sbt-low-end/releases/download/v0.2.0/S.B.T-Setup.exe",
            "https://github.com/owner/other/releases/download/v0.2.0/S.B.T-Setup.exe",
            "https://github.com/owner/sbt-low-end/issues",
            "https://github.com/owner/sbt-low-end.evil.example/releases",
            "https://api.github.com/repos/owner/sbt-low-end/issues",
            "https://api.github.com/repos/owner/sbt-low-end/releases?per_page=100&x=1",
            "http://github.com/owner/sbt-low-end/releases",
            "https://user:pass@github.com/owner/sbt-low-end/releases",
            "https://github.com:8443/owner/sbt-low-end/releases",
            "https://evil.example.com/S.B.T-Setup.exe",
            "https://objects.githubusercontent.com.evil.example/asset",
        ] {
            assert!(!allowed_update_url_for(&url(bad), REPO), "{bad}");
        }
    }

    #[test]
    fn unconfigured_repository_allows_no_update_url() {
        if crate::release_config::repository_configured() {
            return;
        }
        assert!(!allowed_update_url(
            "https://github.com/owner/sbt-low-end/releases/download/v0.2.0/S.B.T-Setup.exe"
        ));
        assert!(repository().is_err());
        assert!(check().is_err());
    }

    #[test]
    fn github_redirects_must_start_at_the_repository_and_stop_at_ten() {
        let github =
            url("https://github.com/owner/sbt-low-end/releases/download/v0.2.0/S.B.T-Setup.exe");
        let cdn = url("https://release-assets.githubusercontent.com/asset?sig=test");
        assert!(allowed_redirect_for(std::slice::from_ref(&github), &cdn, REPO));
        assert!(allowed_redirect_for(&vec![github.clone(); 10], &cdn, REPO));
        assert!(!allowed_redirect_for(&vec![github.clone(); 11], &cdn, REPO));
        // A chain starting at the CDN or at another repository is refused.
        assert!(!allowed_redirect_for(std::slice::from_ref(&cdn), &cdn, REPO));
        let foreign = url("https://github.com/skuza-oss/vodka/releases/download/v0.8.1/vodka-win64.zip");
        assert!(!allowed_redirect_for(std::slice::from_ref(&foreign), &cdn, REPO));
        let previous = [github, cdn];
        for target in [
            "http://objects.githubusercontent.com/asset",
            "https://objects.githubusercontent.com.evil.example/asset",
            "https://user:pass@github.com/asset",
            "https://evil.example/asset",
            "https://git.gtahub.st/skuza/vodka/releases/download/v0.8.1/vodka-win64.zip",
        ] {
            assert!(!allowed_redirect_for(&previous, &url(target), REPO), "{target}");
        }
        assert!(allowed_redirect_for(
            &previous,
            &url("https://objects.githubusercontent.com/asset"),
            REPO
        ));
    }

    #[test]
    fn wrong_checksum_is_rejected() {
        let mut hasher = Sha256::new();
        hasher.update(b"sbt fixture");
        let wrong = "0".repeat(64);
        let error = verify_checksum(hasher, &wrong).unwrap_err().to_string();
        assert!(error.contains("SHA-256 mismatch"), "{error}");
        assert_eq!(parse_checksum(&format!("{wrong}  other.zip"), ASSET_NAME), None);
    }

    #[test]
    fn installer_extract_args_put_nsis_destination_last() {
        let staging = Path::new("C:/S.B.T update/payload");
        let args = installer_extract_args(staging);
        assert_eq!(args[0], "/S");
        assert_eq!(args[1], "/SBTEXTRACT=1");
        assert_eq!(args[2], "/D=C:/S.B.T update/payload");
        assert_eq!(ASSET_NAME, "S.B.T-Setup.exe");
    }

    #[test]
    fn verbatim_paths_are_stripped_for_the_external_installer() {
        // Regression: canonicalize() yields \\?\ paths on Windows, and NSIS
        // silently extracts nowhere for a verbatim /D= destination, which
        // surfaced as "Reading extracted shader pack ... os error 3".
        assert_eq!(
            strip_verbatim_prefix(r"\\?\C:\Users\ad\AppData\Local\S.B.T\payload"),
            r"C:\Users\ad\AppData\Local\S.B.T\payload"
        );
        assert_eq!(
            strip_verbatim_prefix(r"\\?\UNC\server\share\S.B.T\payload"),
            r"\\server\share\S.B.T\payload"
        );
        assert_eq!(strip_verbatim_prefix(r"C:\S.B.T\payload"), r"C:\S.B.T\payload");
        assert_eq!(strip_verbatim_prefix(r"\\server\share"), r"\\server\share");
        let args = installer_extract_args(Path::new(r"\\?\C:\S.B.T update\payload"));
        assert_eq!(args[2], r"/D=C:\S.B.T update\payload");
        let args = installer_extract_args(Path::new(r"\\?\UNC\server\share\payload"));
        assert_eq!(args[2], r"/D=\\server\share\payload");
    }

    #[test]
    fn missing_or_empty_shader_pack_fails_with_friendly_bilingual_error() {
        let payload = tempfile::tempdir().unwrap();
        fs::write(payload.path().join("SBT-Launcher.exe"), b"exe").unwrap();
        for setup in ["missing", "empty"] {
            if setup == "empty" {
                fs::create_dir(payload.path().join("shader-replace")).unwrap();
            }
            let error = validate_extracted_payload(payload.path())
                .unwrap_err()
                .to_string();
            assert!(error.contains("S.B.T-Setup.exe"), "{error}");
            assert!(error.contains("يدوياً"), "{error}");
            assert!(error.contains("manually"), "{error}");
            assert!(error.contains("SBT-Launcher.exe"), "{error}");
            assert!(!error.contains("os error 3"), "{error}");
            let error = shader_inventory_dir(payload.path()).unwrap_err().to_string();
            assert!(error.contains("manually"), "{error}");
            assert!(!error.contains("os error 3"), "{error}");
        }
        // A payload with a shader pack validates.
        fs::write(
            payload.path().join("shader-replace").join("a.pixel.dxil"),
            b"dxil",
        )
        .unwrap();
        assert!(validate_extracted_payload(payload.path()).is_ok());
    }

    #[test]
    fn cancelled_download_stops_before_install() {
        let flag = AtomicBool::new(false);
        assert!(ensure_not_cancelled_flag(&flag).is_ok());
        flag.store(true, AtomicOrdering::SeqCst);
        assert_eq!(
            ensure_not_cancelled_flag(&flag).unwrap_err().to_string(),
            "Update download cancelled."
        );
    }

    #[test]
    fn settings_backup_copies_config_and_ini_without_game_files() {
        let base = tempfile::tempdir().unwrap();
        let data = tempfile::tempdir().unwrap();
        let game = tempfile::tempdir().unwrap();
        fs::write(game.path().join("game_scarlett_master.exe"), b"game").unwrap();
        let ini = crate::settings::path(data.path());
        fs::create_dir_all(ini.parent().unwrap()).unwrap();
        fs::write(&ini, "frame_rate = 60\n").unwrap();
        let mut config = Config::default();
        config.paths.game_dir = game.path().to_owned();
        config.paths.data_dir = data.path().to_owned();
        config.language = "ar".into();
        config.auto_check_updates = false;
        config.skipped_update_version = "0.2.0".into();
        config.save(base.path()).unwrap();

        let backup = backup_user_settings(base.path(), "0.2.0").unwrap();
        let saved: Config =
            serde_json::from_slice(&fs::read(backup.join("launcher-config.json")).unwrap()).unwrap();
        assert_eq!(saved.paths.game_dir, game.path());
        assert_eq!(saved.language, "ar");
        assert!(!saved.auto_check_updates);
        assert_eq!(saved.skipped_update_version, "0.2.0");
        assert_eq!(fs::read_to_string(backup.join("settings.ini")).unwrap(), "frame_rate = 60\n");
        assert!(!backup.join("game_scarlett_master.exe").exists());
        assert_eq!(fs::read(game.path().join("game_scarlett_master.exe")).unwrap(), b"game");
    }

    #[test]
    fn release_allowlist_includes_credits_and_support() {
        for name in [
            "CREDITS.md", "SUPPORT.md", "LICENSE", "README.md", "README_AR.md",
            "CHANGELOG.md", "PERFORMANCE.md", "HOTKEYS.md", "UPDATES.md", "VODKA-VIDEO-AUDIT.md",
        ] {
            assert!(allowed_release_entry(name).is_some(), "{name}");
        }
        for name in ["sbt-release.json", "game.exe", "data/settings.ini", ".env"] {
            assert!(allowed_release_entry(name).is_none(), "{name}");
        }
    }
}
