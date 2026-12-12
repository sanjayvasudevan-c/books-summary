"""Pure sign-up domain check used by the beforeUserCreated blocking function (no Firebase imports)."""


def check_signup(email: str | None, domain: str) -> None:
    """Raise PermissionError unless `email` is exactly one local part at `domain` (case-insensitive).

    An empty domain denies everyone (fail closed).
    """
    if not domain or not email or email.count("@") != 1:
        raise PermissionError("Sign-up is limited to the college email domain.")
    if email.split("@")[1].strip().lower() != domain.strip().lower():
        raise PermissionError("Sign-up is limited to the college email domain.")
