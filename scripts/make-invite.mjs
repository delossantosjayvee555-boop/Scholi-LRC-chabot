// Usage: SCHOLI_INVITE_SECRET=... node scripts/make-invite.mjs <plan> <school-slug> <seats> <link-days> <subscription-end YYYY-MM-DD> [contact-name]
// Example: node scripts/make-invite.mjs campus ssam 800 60 2027-06-30 "Ms. Reyes"
// Prints the link, a ready-to-send email, and a mailto: URL that opens it in your mail app.
import {createInvite, PLANS} from '../lib/entitlements.mjs';
const [plan, tenant = '', seats = '0', days = '30', end = '', name = 'there'] = process.argv.slice(2);
const until = end ? Date.parse(end + 'T23:59:59+08:00') : 0;   // end of that day, Manila time
const base = process.env.SCHOLI_SITE_URL || 'https://scholi-nexus.vercel.app';
const link = base + '/?invite=' + createInvite({plan, tenant, seats: Number(seats), days: Number(days), until});
const subject = 'Your SCHOLI NEXUS access link';
const body = `Hello ${name},

Your school's SCHOLI NEXUS (${PLANS[plan].label}) access is ready.

Open this link, then sign in with your own email. A one-time code will be sent to you:
${link}

${until ? `Your subscription is active until ${end}. The link stops working for new sign-ins after ${days} days.\n` : ''}Please share the link only with your school's staff and students.

Questions? Reply to this email.

SCHOLI NEXUS`;
console.log(link + '\n\n--- EMAIL ---\nSubject: ' + subject + '\n\n' + body + '\n\n--- MAILTO ---\nmailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body));
