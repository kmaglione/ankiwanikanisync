import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { pipeline } from "node:stream/promises";

import { deleteAsync } from "del";
import { dest, lastRun, parallel, series, src, watch } from "gulp";
import changed from "gulp-changed";
import eslint from "gulp-eslint-new";
import htmlhint from "gulp-htmlhint";
import jsonEditor from "gulp-json-editor";
import prettyError from "gulp-prettyerror";
import gulpSass from "gulp-sass";
import stylelint from "gulp-stylelint-esm";
import ts from "gulp-typescript";
import zip from "gulp-zip-plus";
import * as dartSass from "sass";

import { exec } from "./util/exec.ts";
import { mungeSourceMaps } from "./util/sourcemaps.ts";

const sass = gulpSass(dartSass);

const tsProject = ts.createProject("tsconfig.addon.json");

const files = {
    types_ts: "ankiwanikanisync/data/files/types.ts",
    types_py: "ankiwanikanisync/types.py",
    py: [
        "ankiwanikanisync/**/*.py",
        "!ankiwanikanisync/pitch/*.py",
    ],
    py_tests: [
        "tests/**/*.py",
    ],
    manifest: "ankiwanikanisync/manifest.json",
    db: [
        "ankiwanikanisync/**/*.(json|csv|pickle).xz",
        "ankiwanikanisync/config.json",
        "ankiwanikanisync/py.typed",
    ],
    // Note: @(data) is a hack to get the correct glob root.
    ts: [
        "ankiwanikanisync/@(data)/**/*.ts",
        "!**/*.d.ts",
    ],
    js: ["ankiwanikanisync/@(data)/**/*.js"],
    scss: ["ankiwanikanisync/@(data)/**/*.scss"],
    media: ["ankiwanikanisync/@(data)/files/**/*.(woff2|png)"],
    html: ["ankiwanikanisync/@(data)/**/*.html"],
    dist: "dist/ankiwanikanisync/",
    assets_js: [
        "dist/ankiwanikanisync/data/files/*.js",
    ],
    assets_non_js: [
        "dist/ankiwanikanisync/data/files/*",
        "!**/!(_wanakana.min).js",
    ],
    assets_dir: "dist/ankiwanikanisync/data/files/",
    assets_dist: "dist/assets",
};

const watchOpts = {
    delay: 200,
};

export function lint_eslint() {
    return pipeline(
        src([
            ...files.html,
            ...files.js,
            ...files.ts,
        ], { since: lastRun(lint_eslint) }),
        prettyError(),
        eslint(),
        eslint.format(),
        eslint.failAfterError(),
    );
}

export function lint_htmlhint() {
    return pipeline(
        src(files.html, { since: lastRun(lint_htmlhint) }),
        prettyError(),
        htmlhint(".htmlhintrc"),
        htmlhint.failAfterError(),
    );
}

export function lint_stylelint() {
    return pipeline(
        src(files.scss, { since: lastRun(lint_stylelint) }),
        prettyError(),
        stylelint({}),
    );
}

export function lint_ruff() {
    if (process.env.CI) {
        return exec`uv run ruff check --output-format github`;
    } else {
        return exec`uv run ruff check`;
    }
}

export function lint_zmypy() {
    return exec`uv run zmypy`;
}

export async function generate_types() {
    const srcs = [files.types_ts, "scripts/munge_types.py", "gulpfile.ts"];
    const src_st = await Promise.all(srcs.map(f => fs.stat(f)));
    const dest_st = await fs.stat(files.types_py);
    if (src_st.every(st => st.mtime <= dest_st.mtime)) {
        return;
    }

    await exec`rm -f ${files.types_py}`;
    await exec`uv run ts2python -c3.14 -atoplevel -o ${path.dirname(files.types_py)} ${files.types_ts}`;
    await exec`uv run ruff format ${files.types_py}`;
    await exec`uv run ruff check --fix ${files.types_py}`;
    await exec`uv run python scripts/munge_types.py ${files.types_py}`;
    await exec`uv run ruff format ${files.types_py}`;
}

export function update_accent_data() {
    const cwd = "./ankiwanikanisync/pitch/";
    return exec({ cwd })`uv run ./update_accent_data.py accent_data.pickle.xz`;
}

export function watch_types() {
    return watch([files.types_ts], watchOpts, generate_types);
}

export function watch_eslint() {
    return watch([
        ...files.html,
        ...files.js,
        ...files.ts,
    ], watchOpts, lint_eslint);
}

export function watch_htmlhint() {
    return watch(files.html, watchOpts, lint_htmlhint);
}

export function watch_stylelint() {
    return watch(files.scss, watchOpts, lint_stylelint);
}

export function watch_ruff() {
    return watch([...files.py, ...files.py_tests], watchOpts, lint_ruff);
}

export function watch_zmypy() {
    return watch([...files.py, ...files.py_tests], watchOpts, lint_zmypy);
}

export const lint = parallel(lint_eslint, lint_htmlhint, lint_ruff, lint_stylelint, lint_zmypy);

export function build_scss() {
    return pipeline(
        src(files.scss, { sourcemaps: true }),
        changed(files.dist, { extension: ".css" }),
        // eslint-disable-next-line @typescript-eslint/unbound-method
        sass().on("error", sass.logError),
        mungeSourceMaps({ sourceRoot: "../../ankiwanikanisync" }),
        dest(files.dist, { sourcemaps: true }),
    );
}

export function watch_scss() {
    return watch(files.scss, watchOpts, build_scss);
}

export async function build_static() {
    const package_json = JSON.parse(
        await fs.readFile(
            path.join(import.meta.dirname, "package.json"),
            { encoding: "utf-8" }),
    ) as Record<string, any>;

    await pipeline(
        src(files.manifest),
        jsonEditor({
            homepage: package_json.homepage as string,
            human_version: package_json.version as string,
        }),
        dest(files.dist),
    );

    return pipeline(
        src([
            ...files.html,
            ...files.js,
            ...files.media,
            ...files.db,
            ...files.py,
        ], { encoding: false }),
        changed(files.dist),
        dest(files.dist),
    );
}

export function build_tf() {
    return pipeline(
        src([
            ...files.db,
            ...files.py,
        ]),
        changed(files.dist),
        dest(files.dist),
    );
}

export function watch_static() {
    return watch([
        ...files.html,
        ...files.js,
        files.manifest,
        ...files.media,
        ...files.db,
        ...files.py,
    ], watchOpts, build_static);
}

export function build_ts() {
    return pipeline(
        src(files.ts, { sourcemaps: true }),
        changed(files.dist, { extension: ".js" }),
        tsProject(),
        mungeSourceMaps(),
        dest(files.dist, { sourcemaps: true }),
    );
}

export function watch_ts() {
    return watch(files.ts, watchOpts, build_ts);
}

export function clean() {
    return deleteAsync(`${files.dist}**/*`);
}

export function export_js_assets() {
    return exec`nyc instrument ${files.assets_dir} ${files.assets_dist}`;
}

export function export_non_js_assets() {
    return pipeline(
        src(files.assets_non_js, { encoding: false }),
        changed(files.assets_dist),
        dest(files.assets_dist),
    );
}

export const export_assets = parallel(
    export_js_assets,
    export_non_js_assets,
);

export const build = series(
    parallel(
        clean,
        generate_types,
    ),
    parallel(
        build_scss,
        build_static,
        build_ts,
        lint,
    ),
    export_assets,
);

export const build_quick = series(
    generate_types,
    parallel(
        build_scss,
        build_static,
        build_ts,
    ));

function getInstallPath(): string {
    if (process.env.ANKIWANIKANISYNC_INSTALL_PATH) {
        return process.env.ANKIWANIKANISYNC_INSTALL_PATH;
    }
    const home = os.homedir();
    let dir: string;
    switch (os.platform()) {
    case "darwin":
        dir = path.join(home, "Library/Application Support/Anki2");
        break;
    case "win32":
        dir = path.join(process.env.APPDATA, "Anki2");
        break;
    default:
        dir = path.join(
            process.env.XDG_DATA_HOME || path.join(home, ".local/share/"),
            "Anki2");
    }
    return path.join(dir, "addons21/ankiwanikanisync");
}

function relativePath(pathStr: string): string {
    return path.relative(import.meta.dirname, pathStr).replace("\\", "/");
}

function doInstall() {
    const destDir = `${relativePath(getInstallPath())}/`;
    return src(`${files.dist}**/*`, { encoding: false })
        .pipe(changed(destDir))
        .pipe(dest(destDir));
}

export const install = series(build, doInstall);

export const install_quick = series(build_quick, doInstall);

function shouldCompress(path: string): boolean {
    return !path.endsWith(".xz");
}

export function export_zip() {
    return pipeline(
        src(`${files.dist}**/*`, { encoding: false }),
        zip("ankiwanikanisync.zip", { compress: shouldCompress }),
        dest("./"),
    );
}

export const dist = series(build, export_zip);

export function watch_assets_js() {
    return watch(files.assets_js, watchOpts, export_js_assets);
}

export function watch_assets_non_js() {
    return watch(files.assets_non_js, watchOpts, export_non_js_assets);
}

export function watch_dist() {
    return watch(`${files.dist}**/*`, watchOpts, doInstall);
}

export const watch_lint = parallel(
    watch_eslint,
    watch_htmlhint,
    watch_ruff,
    watch_stylelint,
    watch_zmypy,
);

export const watch_all = parallel(
    watch_scss,
    watch_static,
    watch_ts,
    watch_dist,
    watch_types,
    watch_assets_js,
    watch_assets_non_js,
);
