declare module "gulp-changed" {
    import File from "vinyl";

    export interface Comparator {
        /**
         * @param sourceFile File to operate on
         * @param destPath Destination for sourceFile as an absolute path
         */
        (sourceFile: File, destPath: string): void | File | Promise<File | void>;
    }

    export interface Destination {
        (file: string | Buffer): string;
    }

    export interface Options {
        /**
         * The working directory the folder is relative to.
         * @default process.cwd()
         */
        cwd?: string | undefined;

        /**
         * Extension of the destination files.
         */
        extension?: string | undefined;

        /**
         * Function that determines whether the source file is different from the destination file.
         * @default changed.compareLastModifiedTime
         */
        hasChanged?: Comparator | undefined;

        /**
         * Function to transform the path to the destination file. Should return the absolute path to the (renamed) destination file.
         */
        transformPath?: ((destPath: string) => string) | undefined;
    }

    export function compareLastModifiedTime(
        sourceFile: File,
        destPath: string,
    ): Promise<File | void>;
    export function compareContents(sourceFile: File, destPath: string): Promise<File | void>;

    export default function (
        destination: string | Destination,
        options?: Options,
    ): NodeJS.ReadWriteStream;
}
