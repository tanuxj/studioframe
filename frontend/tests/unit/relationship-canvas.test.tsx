// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { RelationshipCanvas } from "@/modules/scripts/screenplay/ui/relationship-canvas";

afterEach(cleanup);
const props = {
  characters: [
    { id: "mara", name: "MARA" },
    { id: "eli", name: "ELI" },
  ],
  active: "MARA",
  relationships: [],
  layout: { mara: { x: 10, y: 20 } },
  editable: true,
  onLayout: vi.fn(),
  onConnect: vi.fn(),
  onOpen: vi.fn(),
  onEdit: vi.fn(),
};
describe("relationship canvas interaction", () => {
  it("connects chosen characters and allows cancelling a connection", () => {
    const onConnect = vi.fn();
    render(<RelationshipCanvas {...props} onConnect={onConnect} />);
    fireEvent.click(screen.getByRole("button", { name: "Connect from MARA" }));
    expect(
      screen.getByRole("button", { name: "Connect from MARA" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Connect to ELI" }));
    expect(onConnect).toHaveBeenCalledExactlyOnceWith("MARA", "ELI");
    fireEvent.click(screen.getByRole("button", { name: "Connect from MARA" }));
    fireEvent.keyDown(screen.getByRole("button", { name: "Connect to ELI" }), {
      key: "Escape",
    });
    expect(
      screen.queryByRole("button", { name: "Connect to ELI" }),
    ).not.toBeInTheDocument();
  });
  it("moves a character with the keyboard, leaving the other coordinates intact", () => {
    const onLayout = vi.fn();
    render(<RelationshipCanvas {...props} onLayout={onLayout} />);
    fireEvent.keyDown(screen.getByRole("button", { name: /Move MARA/ }), {
      key: "ArrowRight",
      shiftKey: true,
    });
    expect(onLayout).toHaveBeenCalledExactlyOnceWith("mara", { x: 50, y: 20 });
  });
  it("opens edge details and keeps navigation available in read-only mode", () => {
    const onOpen = vi.fn(),
      onEdit = vi.fn();
    render(
      <RelationshipCanvas
        {...props}
        editable={false}
        relationships={[
          { id: "r1", from: "MARA", to: "ELI", label: "Hidden rivals" },
        ]}
        onOpen={onOpen}
        onEdit={onEdit}
      />,
    );
    expect(
      screen.queryByRole("button", { name: /Connect from/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Move MARA/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Open MARA's profile" }),
    );
    expect(onOpen).toHaveBeenCalledWith("MARA");
    fireEvent.click(
      screen.getByRole("button", { name: /Edit relationship between/ }),
    );
    expect(onEdit).toHaveBeenCalledWith("r1");
    expect(screen.getByText("Hidden rivals")).toBeInTheDocument();
  });
});
