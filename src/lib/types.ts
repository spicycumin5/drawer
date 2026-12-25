export type Box = { x: number; y: number; w: number; h: number }; // fractions of the image, 0..1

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
  cutout?: Blob | null; // the garment on a clear background
  material: string;
  suggested: PieceFacts | null; // what the model said, kept to measure accuracy
  removed: boolean;
};

export type Outfit = {
  id: string;
  createdAt: number;
  image: Blob;
  width: number;
  height: number;
  status: "waiting" | "reading" | "review" | "checked" | "failed";
  error?: string;
  readBy?: number; // which version of the photo reader produced the pieces
  pieces: Piece[];
};

export type FoundPiece = PieceFacts & { box: Box; cutout: Blob };

/** Any photo reader (in-browser today, a hosted model later) fits this shape. */
export type PhotoReader = (
  image: Blob,
  onProgress: (message: string) => void,
) => Promise<FoundPiece[]>;
