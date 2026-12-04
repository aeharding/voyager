import { beforeEach, describe, expect, it, vi } from "vitest";

import { getClient } from "#/services/client";
import { AppDispatch } from "#/store";

import { login } from "./authSlice";

const mockClient = {
  connect: vi.fn(),
  login: vi.fn(),
  software: { name: "lemmy", version: "0.19.0" },
};

vi.mock("#/services/client", () => ({
  getClient: vi.fn(() => mockClient),
}));

vi.mock("#/services/db/index", () => ({
  default: {},
  db: {},
}));

describe("authSlice login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.connect.mockResolvedValue({ software: mockClient.software });
    mockClient.login.mockResolvedValue({ jwt: "test-jwt" });
  });

  it("clamps passwords to 60 characters on Lemmy", async () => {
    mockClient.software = { name: "lemmy", version: "0.19.11" };
    const dispatch = vi
      .fn()
      .mockResolvedValue(undefined) as unknown as AppDispatch;
    const longPassword = "a".repeat(64);

    await login("lemmy.world", "alice", longPassword)(dispatch);

    expect(getClient).toHaveBeenCalledWith("lemmy.world");
    expect(mockClient.connect).toHaveBeenCalledOnce();
    expect(mockClient.login).toHaveBeenCalledWith({
      username_or_email: "alice",
      password: "a".repeat(60),
      totp_2fa_token: undefined,
    });
  });

  it("does not truncate passwords on PieFed", async () => {
    mockClient.software = { name: "piefed", version: "1.9.3" };
    const dispatch = vi
      .fn()
      .mockResolvedValue(undefined) as unknown as AppDispatch;
    const longPassword = "b".repeat(64);

    await login("piefed.social", "alice", longPassword, "123456")(dispatch);

    expect(getClient).toHaveBeenCalledWith("piefed.social");
    expect(mockClient.connect).toHaveBeenCalledOnce();
    expect(mockClient.login).toHaveBeenCalledWith({
      username_or_email: "alice",
      password: longPassword,
      totp_2fa_token: "123456",
    });
  });
});
