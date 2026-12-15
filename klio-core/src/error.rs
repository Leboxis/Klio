use thiserror::Error;

#[derive(Debug, Clone, Error, uniffi::Error)]
pub enum KlioError {
    #[error("Authentification requise")]
    AuthRequired,
    #[error("Entrée invalide : {message}")]
    InvalidInput { message: String },
    #[error("Erreur API ({status}) {code} : {description}")]
    Api {
        code: String,
        description: String,
        status: u16,
    },
    #[error("Erreur réseau : {message}")]
    Network { message: String },
    #[error("Erreur cache : {message}")]
    Cache { message: String },
    #[error("Erreur E/S : {message}")]
    Io { message: String },
    #[error("Opération annulée")]
    Cancelled,
    #[error("Miniature indisponible")]
    ThumbnailUnavailable,
}

impl KlioError {
    pub fn invalid(msg: impl Into<String>) -> Self {
        Self::InvalidInput {
            message: msg.into(),
        }
    }

    pub fn cache(msg: impl std::fmt::Display) -> Self {
        Self::Cache {
            message: msg.to_string(),
        }
    }
}

impl From<std::io::Error> for KlioError {
    fn from(e: std::io::Error) -> Self {
        Self::Io {
            message: e.to_string(),
        }
    }
}

impl From<reqwest::Error> for KlioError {
    fn from(e: reqwest::Error) -> Self {
        Self::Network {
            message: e.to_string(),
        }
    }
}
