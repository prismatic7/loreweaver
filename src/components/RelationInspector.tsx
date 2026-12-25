import React from "react";
import { X } from "lucide-react";
import { CampaignNote } from "../types";
import { Relation, incomingRelations } from "../utils/relations";

export interface SelectedEdge {
  from: CampaignNote;
  to: CampaignNote;
  relation: Relation;
}

interface RelationInspectorProps {
  edge: SelectedEdge | null;
  allNotes: CampaignNote[];
  onOpenNote: (noteId: string) => void;
  onClose: () => void;
}

function formatField(label: string, value: string | undefined): React.ReactNode {
  if (!value) return null;
  return (
    <div style={{ display: "flex", gap: "4px", fontSize: "12px" }}>
      <span style={{ color: "var(--muted)", minWidth: "70px" }}>{label}</span>
      <span style={{ color: "var(--fg)" }}>{value}</span>
    </div>
  );
}

export const RelationInspector: React.FC<RelationInspectorProps> = ({
  edge,
  allNotes,
  onOpenNote,
  onClose,
}) => {
  if (!edge) {
    return (
      <div
        data-od-id="relation-inspector"
        style={{
          width: "280px",
          borderLeft: "1px solid var(--border)",
          background: "var(--surface)",
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          overflowY: "auto",
        }}
      >
        <h3
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "14px",
            fontWeight: 600,
            margin: 0,
            color: "var(--fg)",
          }}
        >
          Relationship
        </h3>
        <p style={{ fontSize: "12px", color: "var(--muted)", margin: 0 }}>
          No relationship selected
        </p>
      </div>
    );
  }

  const { from, to, relation } = edge;
  const incoming = incomingRelations(allNotes, to.id).filter(
    (r) => r.sourceNote.id !== from.id,
  );

  return (
    <div
      data-od-id="relation-inspector"
      style={{
        width: "280px",
        borderLeft: "1px solid var(--border)",
        background: "var(--surface)",
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        overflowY: "auto",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h3
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "14px",
            fontWeight: 600,
            margin: 0,
            color: "var(--fg)",
          }}
        >
          Relationship
        </h3>
        <button
          onClick={onClose}
          title="Close inspector"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 24,
            height: 24,
            background: "transparent",
            border: "none",
            cursor: "pointer",
            color: "var(--muted)",
          }}
          data-od-id="relation-inspector-close"
        >
          <X size={14} />
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        {formatField("From", from.title)}
        {formatField("To", to.title)}
        {formatField("Meaning", relation.meaning)}
        {formatField("Status", relation.status)}
        {formatField("Strength", String(relation.strength))}
        {relation.since && formatField("Since", relation.since)}
        {relation.until && formatField("Until", relation.until)}
        {relation.note && formatField("Note", relation.note)}
      </div>

      <div style={{ borderTop: "1px solid var(--border)", paddingTop: "12px" }}>
        <h4
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "12px",
            fontWeight: 600,
            margin: "0 0 8px 0",
            color: "var(--fg)",
          }}
        >
          Incoming
        </h4>
        {incoming.length === 0 ? (
          <p style={{ fontSize: "12px", color: "var(--muted)", margin: 0 }}>
            No notes point here
          </p>
        ) : (
          <ul
            style={{
              listStyle: "none",
              margin: 0,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            {incoming.map((r, idx) => (
              <li
                key={`${r.sourceNote.id}-${r.target}-${idx}`}
                style={{
                  padding: "8px",
                  borderRadius: "var(--radius)",
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                }}
              >
                <button
                  onClick={() => onOpenNote(r.sourceNote.id)}
                  style={{
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    margin: 0,
                    color: "var(--accent)",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: 600,
                    textAlign: "left",
                  }}
                >
                  {r.sourceNote.title}
                </button>
                <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "2px" }}>
                  {r.meaning || "related"}
                  {r.status !== "current" && ` · ${r.status}`}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default RelationInspector;
