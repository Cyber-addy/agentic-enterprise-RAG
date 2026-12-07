window.APP_CONFIG = {
    API_BASE_URL:
        (
            window.location.hostname === "127.0.0.1" ||
            window.location.hostname === "localhost"
        )
        ? "http://127.0.0.1:5001"
        : "https://penguin-mrna-archives-ampland.trycloudflare.com"
};