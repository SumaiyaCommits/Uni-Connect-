// The reset link carries a secret token, so the page must not pass it on to other sites.
export const metadata = {
    title: "Reset password",
    referrer: "no-referrer",
    robots: { index: false, follow: false },
};

export default function ResetPasswordLayout({ children }) {
    return children;
}