import { Transform } from "node:stream";

interface SourceMap {
    version: number;
    file: string;
    sourceRoot?: string;
    sources: string[];
    sourcesContent: string[];
    mappings: string;
}

interface StreamFile {
    sourceMap?: SourceMap;
}

interface Opts {
    sourceRoot?: string;
}

export function mungeSourceMaps(opts: Opts = {}) {
    return new Transform({
        readableObjectMode: true,
        writableObjectMode: true,

        transform(file: StreamFile, _encoding, callback) {
            const map = file.sourceMap;
            if (map) {
                const ff = map.file.split("/");
                map.file = ff.pop();

                let relPath = ff.map(() => "..").join("/");
                if (opts.sourceRoot) {
                    relPath += `/${opts.sourceRoot}`;
                }
                if (relPath) {
                    map.sourceRoot = map.sourceRoot ? `{relPath}/${map.sourceRoot}` : relPath;
                    map.sourceRoot = map.sourceRoot.replaceAll("//", "/");
                }
            }
            this.push(file);
            callback();
        },
    });
}
