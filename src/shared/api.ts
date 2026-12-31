import type {
  Backlink, Beside, Board, BoardInput, BoardLayout, Card, CardInput, ConflictCopy, DocFile, DocSummary, ItemKind, OpenFolderResult, FeedbackEntry, OneOnOnePerson, PasswordEntry, PasswordInput, SearchResult, Settings, Theme, TimeOffEntry, TimeOffPerson, UpdateStatus, VaultInfo, WhiteboardElement, WhiteboardOperation, WorkspaceGroup, WorkspaceItemKind
} from './types';

/**
 * Everything the renderer can ask the main process for.
 * Each method becomes one call over the single invoke channel (see ipc.ts).
 */
export interface Api {
  // settings
  getSettings(): Promise<Settings>;
  setUserName(name: string): Promise<void>;
  setOpenLastVault(value: boolean): Promise<void>;
  setActiveVault(vaultId: string): Promise<void>;
  /** Saves the theme and applies it to the window's own controls. */
  setTheme(theme: Theme): Promise<void>;
  /** App updates (from GitHub releases). */
  getUpdateStatus(): Promise<UpdateStatus>;
  checkForUpdates(): Promise<UpdateStatus>;
  /** Restarts into a downloaded update, or opens the download of a newer version. */
  installUpdate(): Promise<void>;

  // vaults
  listVaults(): Promise<VaultInfo[]>;
  pickFolder(title: string): Promise<string | null>;
  createVault(name: string, parentFolder: string, personal: boolean): Promise<VaultInfo>;
  openFolder(folder: string): Promise<OpenFolderResult>;
  convertFolder(folder: string, name: string, personal: boolean): Promise<VaultInfo>;
  setVaultPersonal(vaultId: string, personal: boolean): Promise<void>;
  /** Features hidden in this vault, for everyone who opens it (saved in _vault.md). Everything not listed is shown. */
  setVaultFeatures(vaultId: string, hidden: string[]): Promise<void>;
  removeVault(vaultId: string): Promise<void>;
  locateVault(vaultId: string, folder: string): Promise<VaultInfo>;
  revealInFolder(vaultId: string, relativePath: string): Promise<void>;

  // workspaces (groups of collections, boards and logins; _workspaces.md)
  listWorkspaces(vaultId: string): Promise<WorkspaceGroup[]>;
  /** Creates (no id) or renames a workspace. Returns its id. */
  saveWorkspace(vaultId: string, workspace: { id?: string; name: string }): Promise<string>;
  deleteWorkspace(vaultId: string, workspaceId: string): Promise<void>;
  /** Puts one or more items in a workspace ('' = in none). */
  assignToWorkspace(vaultId: string, kind: WorkspaceItemKind, ref: string | string[], workspaceId: string): Promise<void>;

  // boards and cards
  listBoards(vaultId: string): Promise<Board[]>;
  saveBoard(vaultId: string, board: BoardInput): Promise<Board>;
  deleteBoard(vaultId: string, boardId: string): Promise<void>;
  listBoardCollections(vaultId: string): Promise<BoardLayout>;
  /** Creates (no id) or renames a collection of boards. Returns its id. */
  saveBoardCollection(vaultId: string, collection: { id?: string; name: string }): Promise<string>;
  /** Removes the grouping only: its boards stay. */
  deleteBoardCollection(vaultId: string, collectionId: string): Promise<void>;
  placeBoardCollection(vaultId: string, collectionId: string, beside: Beside): Promise<void>;
  /** Puts a board in a collection ('' = in none), next to another board or at the end. */
  placeBoard(vaultId: string, boardId: string, collectionId: string, beside: Beside | null): Promise<void>;
  listCards(vaultId: string, boardId: string): Promise<Card[]>;
  listAllCards(vaultId: string): Promise<Card[]>;
  saveCard(vaultId: string, card: CardInput, expectedHash: string | null): Promise<Card>;
  moveCard(vaultId: string, boardId: string, cardId: string, status: string, beforeId: string | null): Promise<void>;
  deleteCard(vaultId: string, boardId: string, cardId: string): Promise<void>;

  // whiteboards
  listWhiteboard(vaultId: string, boardId: string): Promise<WhiteboardElement[]>;
  /** Returns the ids whose text was not saved because someone else changed or deleted it. */
  updateWhiteboard(vaultId: string, boardId: string, operations: WhiteboardOperation[]): Promise<string[]>;
  /** Returns the file name of the stored image. */
  saveWhiteboardImage(vaultId: string, boardId: string, extension: string, bytes: Uint8Array): Promise<string>;
  readWhiteboardImage(vaultId: string, boardId: string, name: string): Promise<Uint8Array>;
  /** Asks where to save a picture of a whiteboard. False when the person cancels. */
  exportJpg(name: string, bytes: Uint8Array): Promise<boolean>;

  // docs
  listDocs(vaultId: string): Promise<DocSummary[]>;
  readDoc(vaultId: string, path: string): Promise<DocFile>;
  writeDoc(vaultId: string, path: string, text: string, expectedHash: string | null): Promise<{ hash: string; modified: number }>;
  createDoc(vaultId: string, path: string, text: string): Promise<DocFile>;
  deleteDoc(vaultId: string, path: string): Promise<void>;
  moveDoc(vaultId: string, from: string, to: string): Promise<void>;
  listDocFolders(vaultId: string): Promise<string[]>;
  createDocFolder(vaultId: string, path: string): Promise<void>;
  renameDocFolder(vaultId: string, from: string, to: string): Promise<void>;
  deleteDocFolder(vaultId: string, path: string): Promise<void>;
  saveAttachment(vaultId: string, docPath: string, extension: string, bytes: Uint8Array): Promise<string>;
  /** Manual order of each Docs folder that has one, keyed by folder ('' = Docs/: collections and loose pages). */
  listDocOrders(vaultId: string): Promise<Record<string, string[]>>;
  setDocOrder(vaultId: string, folder: string, names: string[]): Promise<void>;

  // time off (one file per person in "Time off/")
  listTimeOff(vaultId: string): Promise<TimeOffPerson[]>;
  saveTimeOff(vaultId: string, person: string, entry: Omit<TimeOffEntry, 'id'> & { id?: string }): Promise<TimeOffEntry>;
  deleteTimeOff(vaultId: string, person: string, entryId: string): Promise<void>;
  setTimeOffAllowance(vaultId: string, person: string, allowance: number, year?: string): Promise<void>;

  // 1:1 notes (kept in the vault they are about)
  listOneOnOnes(vaultId: string): Promise<OneOnOnePerson[]>;
  readOneOnOne(vaultId: string, person: string, meetingId: string): Promise<DocFile>;
  writeOneOnOne(vaultId: string, person: string, meetingId: string, text: string, expectedHash: string | null): Promise<{ hash: string; modified: number }>;
  startOneOnOne(vaultId: string, person: string, date: string): Promise<string>;
  deleteOneOnOne(vaultId: string, person: string, meetingId: string): Promise<void>;
  setOneOnOneAgenda(vaultId: string, person: string, topics: string[]): Promise<void>;
  setOneOnOneCadence(vaultId: string, person: string, days: number): Promise<void>;
  saveFeedback(vaultId: string, person: string, entry: Omit<FeedbackEntry, 'id'> & { id?: string }): Promise<void>;
  deleteFeedback(vaultId: string, person: string, entryId: string): Promise<void>;
  createReview(vaultId: string, person: string, title: string): Promise<string>;
  readReview(vaultId: string, person: string, reviewId: string): Promise<DocFile>;
  writeReview(vaultId: string, person: string, reviewId: string, text: string, expectedHash: string | null): Promise<{ hash: string; modified: number }>;
  renameReview(vaultId: string, person: string, reviewId: string, title: string): Promise<string>;
  deleteReview(vaultId: string, person: string, reviewId: string): Promise<void>;

  // shared passwords (one readable Markdown file per login in Passwords/)
  listPasswords(vaultId: string): Promise<PasswordEntry[]>;
  /** Copies the password (or the user) to the clipboard and clears it again after a short while. */
  copyPasswordField(vaultId: string, id: string, field: 'password' | 'username'): Promise<void>;
  savePassword(vaultId: string, input: PasswordInput, expectedHash: string | null): Promise<PasswordEntry>;
  deletePassword(vaultId: string, id: string): Promise<void>;
  generatePassword(length: number): Promise<string>;

  // search and links
  search(query: string, vaultIds: string[]): Promise<SearchResult[]>;
  backlinks(vaultId: string, target: { kind: ItemKind; title: string; ref: string }): Promise<Backlink[]>;

  // sync conflicts
  listConflicts(vaultId: string): Promise<ConflictCopy[]>;
  readVaultFile(vaultId: string, path: string): Promise<string>;
  resolveConflict(vaultId: string, copy: string, keep: 'original' | 'copy'): Promise<void>;

  // team
  listPeople(vaultId: string): Promise<string[]>;
  listTeam(vaultId: string): Promise<string[]>;
  addTeamMember(vaultId: string, name: string): Promise<void>;
  removeTeamMember(vaultId: string, name: string): Promise<void>;
}

export type ApiMethod = keyof Api;
