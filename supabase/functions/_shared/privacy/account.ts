import { db } from '../db.ts';
import { logError } from '../http.ts';
import { sendMail } from '../mail.ts';
import { deleteFiles } from './files.ts';

/** The last email. Like the one with the code, its words are here and not in an app. */
const GOODBYE = {
  en: {
    subject: 'Your Pehlook account is deleted',
    text: 'Your account, photos, previews and everything you saved are deleted. Backups are overwritten within 35 days. We will not write to you again.',
  },
  hi: {
    subject: 'आपका Pehlook खाता हटा दिया गया है',
    text: 'आपका खाता, फ़ोटो, प्रीव्यू और सेव की हुई हर चीज़ हटा दी गई है। बैकअप 35 दिनों में मिट जाते हैं। हम आपको फिर नहीं लिखेंगे।',
  },
};

/** Files first, then rows. If it stops anywhere, the next run begins again and nothing is lost. */
export async function deleteAccount(request: string, userId: string) {
  const { data } = await db().rpc('files_of_user', { p_user: userId }).throwOnError();
  const files = data as string[];
  if ((await deleteFiles(files)).length < files.length) throw new Error('Some files are left');
  const erased = await db().rpc('erase_user', { p_request: request }).throwOnError();
  const { email, locale } = erased.data as { email: string | null; locale: string };
  if (!email) return;
  // Only now is it true. The address is forgotten, so an email that fails is not sent again.
  const { subject, text } = GOODBYE[locale.startsWith('hi') ? 'hi' : 'en'];
  try {
    await sendMail(email, subject, `<p style="font-size: 16px">${text}</p>`);
  } catch (error) {
    logError('goodbye-mail', error);
  }
}
