import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from "@fastify/type-provider-zod";
import type { FastifyError, FastifyPluginAsync, FastifyReply } from "fastify";
import fp from "fastify-plugin";
import { z } from "zod";
import { ERROR_STATUS, ApiError, errorBody, type ErrorCode } from "../lib/api-error.js";

export const NOT_FOUND_MESSAGE = "There is no such route.";

const NOT_FOUND_RATE_LIMIT = { max: 60, timeWindow: "1 minute" } as const;

export function sendError(reply: FastifyReply, code: ErrorCode, message: string): FastifyReply {
  return reply.code(ERROR_STATUS[code]).send(errorBody(code, message));
}

function describeIssue(path: string, message: string | undefined): string {
  const text = message ?? "The request is not valid.";
  return path ? `${path}: ${text}` : text;
}

function clientErrorCode(status: number): ErrorCode {
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  return "validation";
}

function statusOf(error: unknown): number | undefined {
  const status = (error as Partial<FastifyError> | null)?.statusCode;
  return typeof status === "number" ? status : undefined;
}

const errorHandling: FastifyPluginAsync = async (app) => {
  app.setErrorHandler((error: unknown, request, reply) => {
    if (error instanceof ApiError) return sendError(reply, error.code, error.message);

    if (hasZodFastifySchemaValidationErrors(error)) {
      const issue = error.validation[0];
      const path = (issue?.instancePath ?? "").split("/").filter(Boolean).join(".");
      return sendError(reply, "validation", describeIssue(path, issue?.message));
    }

    if (error instanceof z.core.$ZodError) {
      const issue = error.issues[0];
      return sendError(reply, "validation", describeIssue(issue?.path.map(String).join(".") ?? "", issue?.message));
    }

    const status = statusOf(error);
    if (status !== undefined && status >= 400 && status < 500) {
      const message = error instanceof Error ? error.message : "The request is not valid.";
      return reply.code(status).send(errorBody(clientErrorCode(status), message));
    }

    if (isResponseSerializationError(error)) {
      request.log.error({ err: error }, `${error.method} ${error.url}: the reply doesn't match its schema`);
    } else {
      request.log.error({ err: error }, "unhandled error");
    }
    return sendError(reply, "internal", "Something went wrong on the server.");
  });

  app.setNotFoundHandler({ preHandler: app.rateLimit(NOT_FOUND_RATE_LIMIT) }, (_request, reply) =>
    sendError(reply, "not_found", NOT_FOUND_MESSAGE),
  );
};

export const errors = fp(errorHandling, { name: "errors", dependencies: ["@fastify/rate-limit"] });
