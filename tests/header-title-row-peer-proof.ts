import assert from "node:assert/strict";
import type { Locator } from "playwright";

export type TitleRowPeerGeometry = {
  title: { top: number; bottom: number; mid: number };
  peers: {
    top: number;
    bottom: number;
    mid: number;
    height: number;
    tall: boolean;
    inSameRow: boolean;
  }[];
};

export async function readTitleRowPeerGeometry(
  header: Locator,
): Promise<TitleRowPeerGeometry> {
  return header.evaluate((host) => {
    const frame = host.shadowRoot?.querySelector(".harborline-page-heading");
    const title = frame?.querySelector("h1");
    if (!frame || !title) throw new Error("title row frame required");
    const frameRect = frame.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    const titleTop = titleRect.top - frameRect.top;
    const titleBottom = titleRect.bottom - frameRect.top;
    const titleHeight = titleRect.height;
    const peers = [
      ...frame.querySelectorAll<HTMLElement>(
        ":scope > .page-heading-status-items:not([hidden]), :scope > .page-heading-slot:not([hidden])",
      ),
    ].map((peer) => {
      const rect = peer.getBoundingClientRect();
      const top = rect.top - frameRect.top;
      const height = rect.height;
      const bottom = top + height;
      return {
        top,
        bottom,
        mid: top + height / 2,
        height,
        tall: height > titleHeight * 1.25,
        inSameRow: bottom > titleTop + 1 && top < titleBottom - 1,
      };
    });
    return {
      title: {
        top: titleTop,
        bottom: titleBottom,
        mid: titleTop + titleHeight / 2,
      },
      peers,
    };
  });
}

export function verifyTitleRowPeers(
  geometry: TitleRowPeerGeometry,
  label: string,
  tolerance = 4,
): void {
  assert.ok(geometry.peers.length, label + " expects heading row peers");
  for (const peer of geometry.peers) {
    if (!peer.inSameRow) continue;
    if (peer.tall) {
      assert.ok(
        Math.abs(peer.top - geometry.title.top) <= tolerance,
        `${label} tall peer top aligns with title: ${JSON.stringify({
          peer,
          title: geometry.title,
        })}`,
      );
    } else {
      assert.ok(
        Math.abs(peer.mid - geometry.title.mid) <= tolerance,
        `${label} short peer centers on title: ${JSON.stringify({
          peer,
          title: geometry.title,
        })}`,
      );
    }
  }
}
