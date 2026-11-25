import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import App from "../App";
import { publicRoutes } from "./routes";

afterEach(cleanup);

describe("public route table", () => {
  it("only lists routes that the app actually serves", () => {
    for (const route of publicRoutes) {
      render(
        <MemoryRouter initialEntries={[route.path]}>
          <App />
        </MemoryRouter>,
      );
      expect(
        screen.queryByRole("heading", {
          level: 1,
          name: /This frame is empty/,
        }),
      ).toBeNull();
      cleanup();
    }
  });
});