import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { RelationInspector } from "./RelationInspector";
import { CampaignNote } from "../types";

function makeNote(overrides: Partial<CampaignNote> = {}): CampaignNote {
  return {
    id: "n1",
    title: "Titus Crow",
    path: "People/Titus Crow.md",
    frontmatter: {},
    content: "",
    ...overrides,
  };
}

describe("RelationInspector", () => {
  const from = makeNote({ id: "n1", title: "Titus Crow" });
  const to = makeNote({ id: "n2", title: "Vex" });
  const relation = {
    target: "Vex",
    meaning: "rival",
    strength: 4,
    status: "current" as const,
    since: "1245-03-11",
  };

  it("shows empty state when no edge is selected", () => {
    render(
      <RelationInspector
        edge={null}
        allNotes={[]}
        onOpenNote={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("No relationship selected")).toBeTruthy();
  });

  it("renders the selected edge's fields and endpoints", () => {
    render(
      <RelationInspector
        edge={{ from, to, relation }}
        allNotes={[]}
        onOpenNote={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Titus Crow")).toBeTruthy();
    expect(screen.getByText("Vex")).toBeTruthy();
    expect(screen.getByText("rival")).toBeTruthy();
    expect(screen.getByText("current")).toBeTruthy();
    expect(screen.getByText("1245-03-11")).toBeTruthy();
  });

  it("lists incoming relations from other notes", () => {
    const other = makeNote({
      id: "n3",
      title: "The Harbour",
      frontmatter: {
        relations: [{ target: "Vex", meaning: "ally" }],
      },
    });
    render(
      <RelationInspector
        edge={{ from, to, relation }}
        allNotes={[from, to, other]}
        onOpenNote={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Incoming")).toBeTruthy();
    expect(screen.getByText("The Harbour")).toBeTruthy();
  });

  it("calls onClose when the close button is clicked", () => {
    const onClose = vi.fn();
    render(
      <RelationInspector
        edge={{ from, to, relation }}
        allNotes={[]}
        onOpenNote={vi.fn()}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByTitle("Close inspector"));
    expect(onClose).toHaveBeenCalled();
  });
});
