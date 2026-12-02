import { LINK_ERROR_MESSAGES, NOT_A_GOOGLE_ADDRESS, type LinkErrorCode } from "@almanac/shared";

export class LinkError extends Error {
  readonly statusCode = 422;
  readonly code: LinkErrorCode;

  constructor(code: LinkErrorCode) {
    super(LINK_ERROR_MESSAGES[code]);
    this.name = "LinkError";
    this.code = code;
  }
}

export class AddressError extends Error {
  readonly statusCode = 422;

  constructor() {
    super(NOT_A_GOOGLE_ADDRESS);
    this.name = "AddressError";
  }
}
