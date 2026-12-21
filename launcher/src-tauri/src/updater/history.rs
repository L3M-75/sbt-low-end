//! Release selection is repeated at install time. The UI supplies a tag, never URLs.
//! Releases come only from the configured S.B.T GitHub repository.
use super::*;
use serde::de::DeserializeOwned;

// S.B.T's first release. There are no older S.B.T versions to roll back to
// until a later release exists, and upstream Vodka versions (0.4.x-0.8.x)
// are never S.B.T rollback targets.
const FIRST_SBT_VERSION: &str = "0.1.0";

pub(super) fn stable(tag: &str) -> Option<SemVer> {
    let version = parse_semver(tag)?;
    (tag == format!("v{}.{}.{}", version.major, version.minor, version.patch)).then_some(version)
}

fn rollback_version(tag: &str) -> Result<SemVer> {
    rollback_version_for(tag, CURRENT_VERSION)
}

fn rollback_version_for(tag: &str, current: &str) -> Result<SemVer> {
    let version = stable(tag).context("Choose a stable release tag such as v0.1.0")?;
    ensure!(
        version >= parse_semver(FIRST_SBT_VERSION).unwrap()
            && version < parse_semver(current).context("Invalid launcher version")?,
        "Choose an older S.B.T release from v{FIRST_SBT_VERSION} onward"
    );
    Ok(version)
}

pub(super) fn response_text(response: reqwest::blocking::Response, limit: u64) -> Result<String> {
    ensure!(allowed_response_url(response.url()), "Unexpected release host");
    let mut text = String::new();
    response.take(limit + 1).read_to_string(&mut text)?;
    ensure!(
        text.len() as u64 <= limit,
        "Release response exceeds size limit"
    );
    Ok(text)
}

fn fetch<T: DeserializeOwned>(repo: &str, suffix: &str) -> Result<T> {
    let client = http_client(Duration::from_secs(20))?;
    let response = client
        .get(format!("{}{suffix}", api_url(repo)))
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .send()
        .context("Checking GitHub for S.B.T releases")?;
    ensure!(
        response.status().is_success(),
        "GitHub returned HTTP {}",
        response.status()
    );
    serde_json::from_str(&response_text(response, 8 * 1024 * 1024)?)
        .context("Parsing GitHub release metadata")
}

fn info(repo: &str, release: GitHubRelease, requested: Option<&str>) -> Result<UpdateInfo> {
    let tag = release.tag_name.as_str();
    ensure!(
        !release.draft && !release.prerelease && stable(tag).is_some(),
        "Expected a stable release"
    );
    if let Some(expected) = requested {
        ensure!(tag == expected, "Requested {expected}, but GitHub returned {tag}");
    }
    let page = page_url(repo);
    let release_url = format!("{page}/tag/{tag}");
    // GitHub canonicalizes owner/repo case; the tag itself is digits and dots.
    ensure!(
        release.html_url.eq_ignore_ascii_case(&release_url),
        "Unexpected release page"
    );
    let asset = |name: &str| -> Result<&GitHubAsset> {
        let mut matches = release
            .assets
            .iter()
            .filter(|a| a.name.eq_ignore_ascii_case(name));
        let file = matches
            .next()
            .with_context(|| format!("{tag} is missing {name}"))?;
        ensure!(
            matches.next().is_none() && file.name == name,
            "Ambiguous release asset {name}"
        );
        ensure!(
            file.browser_download_url
                .eq_ignore_ascii_case(&format!("{page}/download/{tag}/{name}")),
            "Unexpected {name} URL for {tag}"
        );
        Ok(file)
    };
    let installer = asset(ASSET_NAME)?;
    let sums = asset(CHECKSUMS_NAME)?;
    ensure!(
        (1..=MAX_RELEASE_ASSET).contains(&installer.size) && (1..=65536).contains(&sums.size),
        "Invalid release asset size"
    );
    let latest_version = tag[1..].to_owned();
    Ok(UpdateInfo {
        current_version: CURRENT_VERSION.to_owned(),
        update_available: is_newer(CURRENT_VERSION, &latest_version),
        latest_version,
        release_name: release
            .name
            .filter(|n| !n.trim().is_empty())
            .unwrap_or_else(|| tag.to_owned()),
        release_url,
        notes: release.body.unwrap_or_default(),
        asset_url: Some(installer.browser_download_url.clone()),
        asset_size: Some(installer.size),
        checksums_url: Some(sums.browser_download_url.clone()),
        source: "GitHub".to_owned(),
    })
}

pub(super) fn release(repo: &str, tag: Option<&str>) -> Result<UpdateInfo> {
    let suffix = match tag {
        Some(tag) => {
            ensure!(stable(tag).is_some(), "Invalid release tag");
            format!("/tags/{tag}")
        }
        None => "/latest".to_owned(),
    };
    info(repo, fetch(repo, &suffix)?, tag)
}

pub(super) fn rollback(tag: &str) -> Result<UpdateInfo> {
    rollback_version(tag)?;
    release(repository()?, Some(tag))
}

fn eligible(repo: &str, releases: Vec<GitHubRelease>) -> Vec<UpdateInfo> {
    eligible_for(repo, releases, CURRENT_VERSION)
}

fn eligible_for(repo: &str, releases: Vec<GitHubRelease>, current: &str) -> Vec<UpdateInfo> {
    let mut versions = std::collections::BTreeMap::new();
    for release in releases {
        if let Ok(version) = rollback_version_for(&release.tag_name, current)
            && let Ok(info) = info(repo, release, None)
        {
            versions.entry(version).or_insert(info);
        }
    }
    versions.into_values().rev().collect()
}

pub fn previous_releases() -> Result<Vec<UpdateInfo>> {
    let repo = repository()?;
    // First S.B.T release: nothing older exists, so do not even ask GitHub
    // (and never offer an upstream version as a rollback target).
    if parse_semver(CURRENT_VERSION).is_some_and(|current| {
        current <= parse_semver(FIRST_SBT_VERSION).unwrap()
    }) {
        return Ok(Vec::new());
    }
    Ok(eligible(repo, fetch(repo, "?per_page=100")?))
}

// The checksum authenticates the installer against the release metadata. Check the
// actual payload as well to catch mislabelled or mixed release artifacts.
// The stamp format is inherited from upstream and kept for core/launcher
// pairing compatibility; it is an internal marker, not user-facing identity.
pub(super) fn build_stamp(exe: &[u8]) -> Result<&[u8]> {
    ensure!(exe.starts_with(b"MZ"), "Not an S.B.T executable");
    let mut stamp = None;
    for (offset, _) in exe.iter().enumerate().filter(|(_, b)| **b == b'V') {
        let Some(id) = exe[offset..]
            .strip_prefix(b"VODKA-BUILD-ID:")
            .and_then(|tail| tail.get(..28))
        else {
            continue;
        };
        if id[..12].iter().all(u8::is_ascii_hexdigit)
            && id[12] == b'-'
            && id[13..27].iter().all(u8::is_ascii_digit)
            && id[27] == b';'
        {
            ensure!(
                stamp.is_none_or(|prev| prev == id),
                "Conflicting S.B.T build IDs"
            );
            stamp = Some(id);
        }
    }
    stamp.context("Missing S.B.T build ID")
}

// A suffix alone does not prove this is a self-update artifact. The runner
// also carries a build ID, so require the launcher's config filename as well.
pub(super) fn launcher_backup(bytes: &[u8]) -> bool {
    const CONFIG: &[u8] = b"launcher-config.json";
    build_stamp(bytes).is_ok() && bytes.windows(CONFIG.len()).any(|word| word == CONFIG)
}

/// Verify a downloaded rollback pair. Rollback eligibility (an older stable
/// S.B.T tag) is enforced by `rollback` before download; this checks that
/// the core and launcher in the archive are the same build and that the
/// launcher reports the requested version.
pub(super) fn verify_pair(tag: &str, core: &[u8], launcher: &[u8]) -> Result<()> {
    let version = stable(tag).context("Choose a stable release tag such as v0.1.0")?;
    ensure!(
        build_stamp(core)? == build_stamp(launcher)?,
        "Launcher and runner builds do not match"
    );
    // Tauri writes both file and product versions in VS_FIXEDFILEINFO.
    // Include its resource key and padding to avoid matching a stray DWORD.
    let ms =
        u32::from(u16::try_from(version.major)?) << 16 | u32::from(u16::try_from(version.minor)?);
    let ls = u32::from(u16::try_from(version.patch)?) << 16;
    let fixed: Vec<u8> = [0xfeef04bd, 0x10000, ms, ls, ms, ls]
        .into_iter()
        .flat_map(u32::to_le_bytes)
        .collect();
    let key = b"V\0S\0_\0V\0E\0R\0S\0I\0O\0N\0_\0I\0N\0F\0O\0\0\0\0\0";
    ensure!(
        launcher.iter().enumerate().any(|(i, byte)| *byte == 0xbd
            && launcher[..i].ends_with(key)
            && launcher[i..].starts_with(&fixed)),
        "Downloaded launcher does not report version {tag}"
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const REPO: &str = "owner/sbt-low-end";

    fn fixture(tag: &str) -> GitHubRelease {
        GitHubRelease {
            tag_name: tag.into(),
            name: None,
            body: None,
            html_url: format!("{}/tag/{tag}", page_url(REPO)),
            draft: false,
            prerelease: false,
            assets: [ASSET_NAME, CHECKSUMS_NAME]
                .map(|name| GitHubAsset {
                    name: name.into(),
                    size: 42,
                    browser_download_url: format!("{}/download/{tag}/{name}", page_url(REPO)),
                })
                .into(),
        }
    }

    #[test]
    fn first_release_has_no_rollback_target() {
        // At v0.1.0 nothing is older, and upstream Vodka versions are not
        // S.B.T releases even though their numbers are higher.
        for tag in ["v0.1.0", "v0.0.9", "v0.4.15", "v0.8.1", "v999.0.0"] {
            assert!(rollback_version_for(tag, "0.1.0").is_err(), "{tag}");
        }
        if !crate::release_config::repository_configured() {
            assert!(previous_releases().is_err());
        } else if CURRENT_VERSION == FIRST_SBT_VERSION {
            assert!(previous_releases().unwrap().is_empty());
        }
    }

    #[test]
    fn rollback_accepts_only_canonical_older_sbt_versions() {
        for tag in [
            "0.1.0",
            "v0.1",
            "v00.1.0",
            "V0.1.0",
            "v0.1.0 ",
            "v0.1.0/../",
            "v0.1.0+local",
            "v0.1.1-beta",
            "v0.0.9",
            "v0.3.0",
            "v999.0.0",
        ] {
            assert!(rollback_version_for(tag, "0.3.0").is_err(), "{tag}");
        }
        assert!(rollback_version_for("v0.1.0", "0.3.0").is_ok());
        assert!(rollback_version_for("v0.2.9", "0.3.0").is_ok());
    }

    #[test]
    fn history_excludes_incomplete_drafts_and_duplicates_and_sorts_numerically() {
        let mut input: Vec<_> = [
            "v0.1.0", "v0.2.0", "v0.1.0", "v0.0.9", "v0.2.1", "v0.2.2", "v0.2.3", "v0.2.4",
        ]
        .map(fixture)
        .into();
        input[4].draft = true;
        input[5].prerelease = true;
        input[6].assets.pop();
        input[7].assets.remove(0);
        assert_eq!(
            eligible_for(REPO, input, "0.3.0")
                .into_iter()
                .map(|i| i.latest_version)
                .collect::<Vec<_>>(),
            ["0.2.0", "0.1.0"]
        );
    }

    #[test]
    fn release_must_match_requested_tag_and_all_urls() {
        let tag = "v0.2.0";
        assert!(info(REPO, fixture(tag), Some(tag)).is_ok());
        assert!(info(REPO, fixture(tag), Some("v0.2.1")).is_err());
        // Assets from another repository (including upstream) are refused.
        let mut bad = fixture(tag);
        bad.assets[1].browser_download_url =
            "https://github.com/skuza-oss/vodka/releases/download/v0.2.0/SHA256SUMS.txt".into();
        assert!(info(REPO, bad, Some(tag)).is_err());
        let mut bad_page = fixture(tag);
        bad_page.html_url = "https://github.com/skuza-oss/vodka/releases/tag/v0.2.0".into();
        assert!(info(REPO, bad_page, Some(tag)).is_err());
        let mut dup = fixture(tag);
        dup.assets.push(fixture(tag).assets.remove(0));
        assert!(info(REPO, dup, Some(tag)).is_err());
        // The old upstream asset name is not an S.B.T release asset.
        let mut old_name = fixture(tag);
        old_name.assets[0].name = "vodka-win64.zip".into();
        assert!(info(REPO, old_name, Some(tag)).is_err());
    }

    #[test]
    fn launcher_must_match_tag_and_core_stamp() {
        let core = b"MZ...VODKA-BUILD-ID:123456789abc-20261212000000;";
        let mut exe = core.to_vec();
        for c in "VS_VERSION_INFO\0\0".encode_utf16() {
            exe.extend(c.to_le_bytes());
        }
        for word in [0xfeef04bdu32, 0x10000, 2, 0, 2, 0] {
            exe.extend(word.to_le_bytes());
        }
        verify_pair("v0.2.0", core, &exe).unwrap();
        assert!(verify_pair("v0.2.1", core, &exe).is_err());
        exe[20] = b'f';
        assert!(verify_pair("v0.2.0", core, &exe).is_err());
        assert!(build_stamp(b"MZ...VODKA-BUILD-ID:dev;").is_err());
    }

    #[test]
    fn missing_or_null_title_and_notes_use_the_release_tag() {
        for nullable in [false, true] {
            let mut json = serde_json::json!({
                "tag_name":"v0.2.0", "draft":false, "prerelease":false,
                "html_url":"https://github.com/owner/sbt-low-end/releases/tag/v0.2.0"
            });
            if nullable {
                json["name"] = serde_json::Value::Null;
                json["body"] = serde_json::Value::Null;
            }
            let mut release: GitHubRelease = serde_json::from_value(json).unwrap();
            release.assets = fixture("v0.2.0").assets;
            let result = info(REPO, release, None).unwrap();
            assert_eq!(result.release_name, "v0.2.0");
            assert_eq!(result.notes, "");
            assert_eq!(result.source, "GitHub");
        }
    }
}
