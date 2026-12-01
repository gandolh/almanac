import rateLimit from "@fastify/rate-limit";
import { serializerCompiler, validatorCompiler } from "@fastify/type-provider-zod";
import Fastify, { type FastifyInstance, type FastifyPluginAsync } from "fastify";
import type { AuthContext } from "../../vendor/ward/ward-auth.js";
import { errors } from "../plugins/errors.js";

export async function featureApp<Options extends object>(
  plugin: FastifyPluginAsync<Options>,
  options: Options,
  userId = "user-1",
): Promise<FastifyInstance> {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(rateLimit, { global: false });
  await app.register(errors);
  app.decorateRequest("auth", null);
  app.addHook("onRequest", async (request) => {
    request.auth = { user: { id: userId, username: "test", role: "user", hasPassword: true } } as AuthContext;
  });
  await app.register(plugin, options);
  return app;
}
