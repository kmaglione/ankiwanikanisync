import fs from "node:fs/promises";
import path from "node:path";

import gulpChanged, { compareLastModifiedTime } from "gulp-changed";
import type { Destination, Options } from "gulp-changed";
import type File from "vinyl";

const root = path.join(import.meta.dirname, "..");

export async function newestMtime(files: string[]): Promise<number> {
    const stats = await Promise.all(files.map((f) => fs.stat(path.join(root, f))));
    return Math.max(...stats.map((st) => st.mtimeMs));
}

interface ChangedOptions extends Options {
    extraDeps?: string[];
}

export function changed(
    dest: string | Destination,
    options: ChangedOptions = {},
): NodeJS.ReadWriteStream {
    const opts: ChangedOptions = { ...options };

    if (options.extraDeps) {
        const depsMtime = newestMtime(options.extraDeps);
        opts.hasChanged = async function (
            sourceFile: File,
            destPath: string,
        ): Promise<void | File> {
            const stat = await fs.stat(destPath);
            if ((await depsMtime) > stat.mtimeMs) {
                return sourceFile;
            }
            return compareLastModifiedTime(sourceFile, destPath);
        };
    }

    return gulpChanged(dest, opts);
}
