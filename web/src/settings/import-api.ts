import { importResultSchema, type ImportRequest, type ImportResult } from "@almanac/shared";
import { apiRequest } from "../api";

export function importIcs(body: ImportRequest): Promise<ImportResult> {
  return apiRequest("/api/import/ics", { method: "POST", body, schema: importResultSchema });
}
