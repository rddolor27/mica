import type { FinishedSignIn } from './appSignIns.ts';

export const SIGN_IN_RETURN_PATH = '/callback';

const SPECIAL_CHARACTERS: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

export function writeSignInPage({ appName, problem }: FinishedSignIn): string {
  const title = problem === null ? 'You are signed in' : 'The sign-in did not work';
  const text =
    problem ?? `Mica can now use ${appName}. You can close this page and go back to Mica.`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <link rel="stylesheet" href="/web/mainColour.css" />
    <link rel="stylesheet" href="/web/style.css" />
    <link rel="stylesheet" href="/web/apps/signInPage.css" />
  </head>
  <body class="sign-in-page">
    <main>
      <h1>${title}</h1>
      <p>${escapeHtml(text)}</p>
    </main>
  </body>
</html>
`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (character) => SPECIAL_CHARACTERS[character] ?? character);
}
