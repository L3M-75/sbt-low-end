//! Compile-time S.B.T release/support configuration.
//!
//! `scripts/build-release.ps1` reads the repository-root `sbt-release.json`
//! and passes these values to Cargo. GitHub Actions may override the
//! repository with `github.repository` and provide the support values from
//! repository variables. Empty or invalid values fail closed: updates and
//! support stay disabled instead of opening an upstream or invented URL.

use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct CryptoWallet {
    pub coin: String,
    pub network: String,
    pub address: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
struct ReleaseConfig {
    github_repository: Option<String>,
    support_url: Option<String>,
    crypto_wallets: Vec<CryptoWallet>,
}

fn valid_repository(value: &str) -> Option<String> {
    let value = value.trim();
    let (owner, repo) = value.split_once('/')?;
    if repo.contains('/')
        || owner.is_empty()
        || owner.len() > 39
        || repo.is_empty()
        || repo.len() > 100
        || owner.starts_with('-')
        || owner.ends_with('-')
        || repo == "."
        || repo == ".."
        || repo.to_ascii_lowercase().ends_with(".git")
        || !owner.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        || !repo
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
    {
        return None;
    }
    let repository = format!("{owner}/{repo}");
    // The upstream repository must never become the S.B.T update/support
    // source: that would replace S.B.T with Vodka. Fail closed instead.
    if repository.eq_ignore_ascii_case("skuza-oss/vodka") {
        return None;
    }
    Some(repository)
}

fn valid_support_url(value: &str) -> Option<String> {
    let value = value.trim();
    let rest = value.strip_prefix("https://")?;
    if value.len() > 2048
        || value.bytes().any(|b| b <= b' ' || b == 0x7f || b == b'\\')
    {
        return None;
    }
    let authority = rest.split(['/', '?', '#']).next()?;
    if authority.is_empty() || authority.contains('@') {
        return None;
    }
    let host = authority.split(':').next()?;
    if !host.contains('.')
        || host.starts_with('.')
        || host.ends_with('.')
        || host.contains("..")
        || !host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'.'))
    {
        return None;
    }
    if let Some((_, port)) = authority.split_once(':') {
        if port.is_empty() || !port.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
    }
    // Upstream support/community pages are not S.B.T support. Reject the
    // exact upstream Ko-fi/Fluxer destinations even if pasted into config;
    // credits for upstream work live in CREDITS.md, not in this link.
    let path = rest[authority.len()..].split(['?', '#']).next().unwrap_or("");
    let path = path.trim_end_matches('/');
    if (host.eq_ignore_ascii_case("ko-fi.com") && path.eq_ignore_ascii_case("/skuza"))
        || (host.eq_ignore_ascii_case("fluxer.gg") && path == "/KWtkSeP9")
    {
        return None;
    }
    Some(value.to_owned())
}

fn valid_text(value: &str, max: usize) -> bool {
    let value = value.trim();
    !value.is_empty()
        && value.chars().count() <= max
        && !value.chars().any(|c| c.is_control())
}

fn valid_wallets(value: &str) -> Vec<CryptoWallet> {
    let Ok(mut wallets) = serde_json::from_str::<Vec<CryptoWallet>>(value) else {
        return Vec::new();
    };
    if wallets.len() > 20 {
        return Vec::new();
    }
    for wallet in &mut wallets {
        wallet.coin = wallet.coin.trim().to_owned();
        wallet.network = wallet.network.trim().to_owned();
        wallet.address = wallet.address.trim().to_owned();
        wallet.label = wallet
            .label
            .take()
            .map(|label| label.trim().to_owned())
            .filter(|label| !label.is_empty());
        // A public receiving address is one token. Reject whitespace so a
        // seed phrase can never be published through this configuration.
        if !valid_text(&wallet.coin, 40)
            || !valid_text(&wallet.network, 60)
            || wallet.address.len() < 8
            || wallet.address.len() > 256
            || wallet.address.chars().any(|c| c.is_whitespace() || c.is_control())
            || wallet.label.as_deref().is_some_and(|label| !valid_text(label, 60))
        {
            return Vec::new();
        }
    }
    wallets
}

fn parse(repository: Option<&str>, support: Option<&str>, wallets: Option<&str>) -> ReleaseConfig {
    ReleaseConfig {
        github_repository: repository.and_then(valid_repository),
        support_url: support.and_then(valid_support_url),
        crypto_wallets: wallets.map(valid_wallets).unwrap_or_default(),
    }
}

fn config() -> &'static ReleaseConfig {
    static CONFIG: OnceLock<ReleaseConfig> = OnceLock::new();
    CONFIG.get_or_init(|| {
        parse(
            option_env!("SBT_GITHUB_REPOSITORY"),
            option_env!("SBT_SUPPORT_URL"),
            option_env!("SBT_CRYPTO_WALLETS_JSON"),
        )
    })
}

pub(crate) fn github_repository() -> Option<&'static str> {
    config().github_repository.as_deref()
}

pub(crate) fn repository_configured() -> bool {
    github_repository().is_some()
}

pub(crate) fn support_url() -> Option<&'static str> {
    config().support_url.as_deref()
}

pub(crate) fn support_configured() -> bool {
    support_url().is_some()
}

pub(crate) fn crypto_wallets() -> &'static [CryptoWallet] {
    &config().crypto_wallets
}

fn releases_url_for(repo: &str) -> String {
    format!("https://github.com/{repo}/releases")
}

pub(crate) fn releases_url() -> Option<String> {
    github_repository().map(releases_url_for)
}

/// Bug-report form in the configured S.B.T repository. The URL carries only
/// fixed template text: never logs, paths, settings or diagnostics data.
/// The user reviews and pastes the copied diagnostics themselves.
fn issue_url_for(repo: &str) -> String {
    format!(
        "https://github.com/{repo}/issues/new?template=bug_report.yml\
         &title=The%20game%20closed%20unexpectedly\
         &what=The%20game%20closed%20unexpectedly.%20See%20diagnostics%20below.\
         &logs=Review%20and%20paste%20the%20copied%20diagnostics%20here."
    )
}

pub(crate) fn issue_url() -> Option<String> {
    github_repository().map(issue_url_for)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_configuration_fails_closed() {
        assert_eq!(parse(None, None, None), ReleaseConfig::default());
        assert_eq!(parse(Some(""), Some(""), Some("[]")), ReleaseConfig::default());
    }

    #[test]
    fn repository_must_be_owner_slash_repo() {
        assert_eq!(valid_repository("owner/sbt-low-end").as_deref(), Some("owner/sbt-low-end"));
        for bad in ["owner", "owner/repo/extra", "-owner/repo", "owner/repo.git", "owner/repo name"] {
            assert_eq!(valid_repository(bad), None, "{bad}");
        }
    }

    #[test]
    fn support_url_must_be_plain_https_without_credentials() {
        assert!(valid_support_url("https://ko-fi.com/example").is_some());
        for bad in [
            "http://ko-fi.com/example",
            "https://user:pass@ko-fi.com/example",
            "https://ko-fi.com/example page",
            "javascript:alert(1)",
        ] {
            assert_eq!(valid_support_url(bad), None, "{bad}");
        }
    }

    #[test]
    fn upstream_identity_is_never_the_sbt_source() {
        assert_eq!(valid_repository("skuza-oss/vodka"), None);
        assert_eq!(valid_repository("Skuza-Oss/Vodka"), None);
        for bad in [
            "https://ko-fi.com/skuza",
            "https://ko-fi.com/skuza/",
            "https://fluxer.gg/KWtkSeP9",
        ] {
            assert_eq!(valid_support_url(bad), None, "{bad}");
        }
    }

    #[test]
    fn configured_repository_builds_only_its_own_urls() {
        assert_eq!(
            releases_url_for("owner/sbt-low-end"),
            "https://github.com/owner/sbt-low-end/releases"
        );
        let issue = issue_url_for("owner/sbt-low-end");
        assert!(issue.starts_with("https://github.com/owner/sbt-low-end/issues/new?"));
        assert!(issue.contains("template=bug_report.yml"));
        assert!(!issue.contains("skuza"));
    }

    #[test]
    fn wallets_are_public_single_token_addresses_only() {
        let wallets = valid_wallets(
            r#"[{"coin":"BTC","network":"Bitcoin","address":"bc1qexampleaddress","label":"Main"}]"#,
        );
        assert_eq!(wallets.len(), 1);
        assert_eq!(wallets[0].label.as_deref(), Some("Main"));

        // Never publish a seed phrase or private-key-like multi-word value.
        assert!(valid_wallets(
            r#"[{"coin":"BTC","network":"Bitcoin","address":"word one word two word three"}]"#
        )
        .is_empty());
        assert!(valid_wallets("not json").is_empty());
    }
}
