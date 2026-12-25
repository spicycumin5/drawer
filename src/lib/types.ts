export type Box = { x: number; y: number; w: number; h: number }; // fractions of the image, 0..1

/** A picture held in memory, or where to find it in the person's account. */
export type Picture = Blob | { path: string };

export type PieceFacts = {
  group: string;
  type: string;
  pattern: string;
  style: string;
  hex: string;
  colorName: string;
};

export type Piece = PieceFacts & {
  id: string;
  box: Box | null; // null when added by hand
  cutout?: Picture | null; // the garment on a clear background
  material: string;
  note?: string; // details that help find it in a shop
  suggested: PieceFacts | null; // what the model said, kept to measure accuracy
  removed: boolean;
  closetId?: string; // the closet item the person says this is
  notSame?: string[]; // closet items they say it isn't
  skipped?: boolean; // left off the watch list
};

export type Outfit = {
  id: string;
  createdAt: number;
  image: Picture;
  width: number;
  height: number;
  status: "waiting" | "reading" | "review" | "checked" | "failed";
  error?: string;
  readBy?: number; // which version of the photo reader produced the pieces
  reader?: Reading["by"];
  readerNote?: string; // why Claude wasn't used
  pieces: Piece[];
};

/** Something the person owns. */
export type ClosetItem = PieceFacts & {
  id: string;
  createdAt: number;
  material: string;
  note?: string;
  cutout: Picture | null;
};

/** What Claude says about a piece, before it is cut out. */
export type NamedPiece = Omit<PieceFacts, "hex"> & { material: string; note: string; box: Box };

export type FoundPiece = PieceFacts & { box: Box; cutout: Blob | null; material?: string; note?: string };

export type Reading = {
  by: "claude" | "device";
  why?: string; // why Claude wasn't used, when it was meant to be
  pieces: FoundPiece[];
};

export type PhotoReader = (
  image: Blob,
  onProgress: (message: string) => void,
  deviceOnly?: boolean,
) => Promise<Reading>;
