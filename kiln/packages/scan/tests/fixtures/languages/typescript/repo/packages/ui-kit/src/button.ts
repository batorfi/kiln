import { colour } from "#theme/colours";
import { readFileSync } from "node:fs";

export class Button {
  private size = 1;

  async render(name: string): Promise<string> {
    if (name) {
      return colour + readFileSync(name, "utf8");
    }
    return "";
  }
}

export interface Look { size: number }
