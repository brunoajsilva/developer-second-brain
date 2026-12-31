// How a vault is laid out on disk. Every name the app reads or writes lives here.

export const VAULT_FILE = '_vault.md';
export const TEAM_FILE = '_team.md';
/** Which collections, boards and logins each workspace holds. */
export const WORKSPACES_FILE = '_workspaces.md';
export const DOCS_DIR = 'Docs';
export const BOARDS_DIR = 'Boards';
export const BOARD_FILE = '_board.md';
/** Collections of boards and the order of both, in Boards/. */
export const BOARD_COLLECTIONS_FILE = '_collections.md';
/** Elements of a whiteboard, inside its board folder: one Markdown file each. */
export const ELEMENTS_DIR = '_elements';
export const TRASH_DIR = '.trash';
export const ATTACHMENTS_DIR = '_attachments';
/** Order of the pages (and, in Docs/, of the collections) of one Docs folder: a Markdown list of names. */
export const DOC_ORDER_FILE = '_order.md';
/** Shared logins: one Markdown file per entry. */
export const PASSWORDS_DIR = 'Passwords';
/** One Markdown file per person with their absences and yearly vacation allowance. */
export const TIME_OFF_DIR = 'Time off';
/** 1:1 notes: one folder per person, one file per meeting. */
export const ONE_ON_ONES_DIR = 'One-on-ones';

/** Names used by vaults created before v0.2 (Portuguese). Only read by the migration. */
export const LEGACY = {
  vaultFile: '_cofre.md',
  teamFile: '_equipa.md',
  trashDir: '.lixo',
  attachmentsDir: '_anexos'
} as const;
