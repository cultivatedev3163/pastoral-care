// Reads the app's settings from wrangler.toml [vars] and secrets.
// Nothing about individual people lives here, only Planning Center ids.

export function getConfig(env) {
  const leaders = JSON.parse(env.LEADERS || '{}'); // { "Catie": 168209178, ... }
  const leaderByPerson = {};
  for (const [option, personId] of Object.entries(leaders)) {
    if (personId) leaderByPerson[String(personId)] = option;
  }
  return {
    pcoBase: env.PCO_BASE || 'https://api.planningcenteronline.com',
    appUrl: (env.APP_URL || '').replace(/\/$/, ''),
    timezone: env.TIMEZONE || 'Australia/Melbourne',
    contactDays: Number(env.CONTACT_DAYS || 14),
    adminPersonId: String(env.ADMIN_PERSON_ID || ''),
    adminName: env.ADMIN_NAME || 'Daniel',
    noteCategoryId: String(env.NOTE_CATEGORY_ID || ''),
    fields: {
      leader: String(env.FIELD_CARE_LEADER || ''),
      status: String(env.FIELD_CARE_STATUS || ''),
      faith: String(env.FIELD_FAITH || ''),
      baptised: String(env.FIELD_BAPTISED || ''),
      group: String(env.FIELD_SMALL_GROUP || ''),
      serving: String(env.FIELD_SERVING || ''),
      flag: String(env.FIELD_FLAG || ''),
    },
    leaders, // option value -> person id
    leaderByPerson, // person id -> option value
    emailFrom: env.EMAIL_FROM || '',
    resendKey: env.RESEND_API_KEY || '',
    clientId: env.PCO_CLIENT_ID || '',
    clientSecret: env.PCO_CLIENT_SECRET || '',
    vapidPublic: env.VAPID_PUBLIC_KEY || '',
    vapidPrivate: env.VAPID_PRIVATE_KEY || '',
    vapidSubject: env.VAPID_SUBJECT || (env.EMAIL_FROM ? 'mailto:' + env.EMAIL_FROM.replace(/^.*<|>.*$/g, '') : 'mailto:care@example.org'),
  };
}

export const STEP_KEYS = ['faith', 'baptised', 'group', 'serving'];
export const STATUSES = ['Engaged', 'Steady', 'Needs Care', 'Urgent'];
export const METHODS = {
  text: 'Text',
  call: 'Phone call',
  person: 'In person',
  email: 'Email',
};
