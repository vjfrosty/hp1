import { z } from 'zod';

/** POST /api/me/age-confirmation */
export const ageConfirmationSchema = z.object({
  confirmed: z.literal(true),
});
export type AgeConfirmationInput = z.infer<typeof ageConfirmationSchema>;

/** Shape returned by GET /api/me. */
export const meSchema = z.object({
  id: z.string().uuid(),
  nickname: z.string(),
  ageConfirmed: z.boolean(),
  isAdmin: z.boolean(),
});
export type Me = z.infer<typeof meSchema>;

/** File name of the GDPR export download, kept from the legacy app. */
export const GDPR_EXPORT_FILE_NAME = 'rakien-pasport-gdpr-export.json';

/** The word the user types to confirm account deletion. */
export const DELETE_ACCOUNT_CONFIRM_WORD = 'ИЗТРИЙ';

/** DELETE /api/me */
export const deleteAccountSchema = z.object({
  confirm: z.literal(DELETE_ACCOUNT_CONFIRM_WORD, { error: `Напишете ${DELETE_ACCOUNT_CONFIRM_WORD}, за да потвърдите.` }),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
