import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import PostTitleLink from "./PostTitleLink";

describe("PostTitleLink", () => {
  it("renders a non-draggable link with the post href", () => {
    render(
      <PostTitleLink href="/posts/lemmy.world/c/test/comments/42">
        Hello World
      </PostTitleLink>,
    );

    const link = screen.getByRole("link", { name: "Hello World" });
    expect(link.getAttribute("href")).toBe(
      "/posts/lemmy.world/c/test/comments/42",
    );
    expect(link.getAttribute("draggable")).toBe("false");
  });

  it("lets plain left-clicks bubble without calling preventDefault so IonItem navigates", () => {
    const parentClick = vi.fn((e: React.MouseEvent) => e.preventDefault());
    render(
      <div onClick={parentClick}>
        <PostTitleLink href="/c/test/comments/42">Hello World</PostTitleLink>
      </div>,
    );

    const link = screen.getByRole("link", { name: "Hello World" });
    fireEvent.click(link, { button: 0 });

    expect(parentClick).toHaveBeenCalledTimes(1);
  });

  it("stops propagation on modifier clicks so the browser opens a new tab without navigating the parent item", () => {
    const parentClick = vi.fn();
    render(
      <div onClick={parentClick}>
        <PostTitleLink href="/c/test/comments/42">Hello World</PostTitleLink>
      </div>,
    );

    const link = screen.getByRole("link", { name: "Hello World" });
    const clickEvent = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    });
    link.dispatchEvent(clickEvent);

    expect(parentClick).not.toHaveBeenCalled();
    expect(clickEvent.defaultPrevented).toBe(false);
  });
});
