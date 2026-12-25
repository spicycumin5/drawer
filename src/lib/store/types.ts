import type { ClosetItem, Outfit, Picture } from "../types";

export type Store = {
  loadOutfits: () => Promise<Outfit[]>;
  saveOutfit: (o: Outfit) => Promise<void>;
  deleteOutfit: (id: string) => Promise<void>;
  loadCloset: () => Promise<ClosetItem[]>;
  saveItem: (i: ClosetItem) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  picture: (p: Picture) => Promise<Blob>;
};
