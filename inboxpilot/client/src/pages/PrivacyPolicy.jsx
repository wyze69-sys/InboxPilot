export default function PrivacyPolicy() {
  return (
    <div className="email-detail">
      <article className="email-content">
        <h1 className="email-detail-subject">Privacy Policy — InboxPilot</h1>
        <p>Last updated: 30 November 2026</p>

        <p>
          InboxPilot is an email productivity assistant operated by Linh Rath Henry (&quot;we&quot;, &quot;us&quot;). This policy explains what data InboxPilot accesses, how it is used, and the choices you have. Contact: linhrathhenry@gmail.com
        </p>

        <h2>Information we access</h2>
        <ul>
          <li>
            Google account profile: your name and email address, used to create and identify your account.
          </li>
          <li>
            Gmail messages (read-only): InboxPilot requests the gmail.readonly permission. We can read your messages but we cannot send, delete, move, or modify any email.
          </li>
        </ul>

        <h2>How your data is used</h2>
        <ul>
          <li>
            To display your inbox and the messages you open inside InboxPilot.
          </li>
          <li>
            When you click Summarize, Extract Tasks, or AI Suggested Reply on a message, that message&apos;s content is sent to Google&apos;s Gemini AI service, which generates the summary, task list, or reply draft you asked for.
          </li>
          <li>
            AI-generated summaries and extracted tasks are stored in your account so you do not have to generate them again.
          </li>
        </ul>

        <h2>What we store</h2>
        <ul>
          <li>Your email address and Google account ID.</li>
          <li>
            Your Google OAuth tokens, stored encrypted (AES-256-GCM) so the app can access Gmail on your behalf while you are signed in.
          </li>
          <li>
            Summaries and tasks you generate. Full email messages are not stored; they are fetched from Gmail when you view them.
          </li>
        </ul>

        <h2>What we never do</h2>
        <ul>
          <li>We never sell your data.</li>
          <li>We never use your data for advertising.</li>
          <li>
            We never share your data with third parties other than the service providers required to run InboxPilot (Google Gemini for AI features, MongoDB Atlas for database storage, and Render and Vercel for hosting).
          </li>
        </ul>

        <h2>Google API Limited Use</h2>
        <p>
          InboxPilot&apos;s use and transfer to any other app of information received from Google APIs will adhere to the Google API Services User Data Policy, including the Limited Use requirements.
        </p>

        <h2>Your choices</h2>
        <ul>
          <li>
            Revoke access at any time at myaccount.google.com/permissions. Revoking stops InboxPilot from accessing your Gmail immediately.
          </li>
          <li>
            Request deletion of your stored data (account, summaries, and tasks) by emailing linhrathhenry@gmail.com. Requests are completed within 30 days.
          </li>
        </ul>

        <h2>Security</h2>
        <p>
          Data is transmitted over HTTPS. Your session is held in an httpOnly cookie, and stored OAuth tokens are encrypted at rest.
        </p>

        <h2>Changes to this policy</h2>
        <p>
          If this policy changes, the updated version will be posted on this page with a new &quot;Last updated&quot; date.
        </p>
      </article>
    </div>
  );
}
