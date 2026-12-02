import { IMPORT_MAX_BYTES, IMPORT_MAX_EVENTS } from "@almanac/shared";

export class ImportLimitError extends Error {
  readonly statusCode: 413 | 422;

  constructor(statusCode: 413 | 422, message: string) {
    super(message);
    this.name = "ImportLimitError";
    this.statusCode = statusCode;
  }
}

export const FILE_TOO_LARGE = `The file is larger than ${IMPORT_MAX_BYTES / 1024 / 1024} MB, the most Almanac imports at once.`;

export function fileTooLarge(): ImportLimitError {
  return new ImportLimitError(413, FILE_TOO_LARGE);
}

export function tooManyEvents(count: number): ImportLimitError {
  return new ImportLimitError(
    422,
    `The file holds ${count} events, and Almanac imports at most ${IMPORT_MAX_EVENTS} from one file.`,
  );
}
