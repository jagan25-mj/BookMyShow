/** Types of the 3D viewer bundle served from /engine/viewer.js (source: src/embed/viewer.ts). */
export interface SeatInfo {
  index: number;
  sectionIndex: number;
  code: string;
  section: string;
  row: string;
  seat: number;
}

export interface StadiumViewer {
  readonly totalSeats: number;
  setStatus(status: Uint8Array): void;
  setSelected(indexes: number[]): void;
  viewSeat(index: number): void;
  overview(): void;
  seatInfo(index: number): SeatInfo | null;
  destroy(): void;
}

export interface ViewerModule {
  SEAT: { available: 0; held: 1; booked: 2; blocked: 3 };
  createStadiumViewer(
    host: HTMLElement,
    opts: {
      stadiumUrl: string;
      currency?: string;
      categories: Array<{ id: string; label: string; price: number }>;
      sectionCategory: string[];
      vipCategory?: string;
      status: Uint8Array;
      selected?: number[];
      maxSelect: number;
      venueName?: string;
      clickMode?: "view" | "select";
      onSeatClick(index: number): void;
    },
  ): Promise<StadiumViewer>;
}
