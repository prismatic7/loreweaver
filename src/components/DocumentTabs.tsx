import React from "react";
import { Pin, X } from "lucide-react";
import { DocumentTab } from "../hooks/useDocumentTabs";

export interface DocumentTabsProps {
  tabs: DocumentTab[];
  activeTabId: string | null;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onTogglePin: (id: string) => void;
}

export const DocumentTabs: React.FC<DocumentTabsProps> = ({
  tabs,
  activeTabId,
  onSelect,
  onClose,
  onTogglePin,
}) => {
  if (tabs.length === 0) return null;

  return (
    <div className="document-tabs" data-od-id="document-tabs" role="tablist">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tab"
          aria-selected={activeTabId === tab.id}
          tabIndex={0}
          className={`document-tab ${activeTabId === tab.id ? "active" : ""} ${tab.pinned ? "pinned" : ""}`}
          data-od-id={`document-tab-${tab.id}`}
          onClick={() => onSelect(tab.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect(tab.id);
            }
          }}
          title={tab.title}
        >
          <span className="document-tab-title">{tab.title}</span>
          <div className="document-tab-actions">
            <button
              type="button"
              className="document-tab-pin"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePin(tab.id);
              }}
              title={tab.pinned ? "Unpin tab" : "Pin tab"}
              data-od-id={`document-tab-pin-${tab.id}`}
            >
              <Pin size={10} />
            </button>
            <button
              type="button"
              className="document-tab-close"
              onClick={(e) => {
                e.stopPropagation();
                onClose(tab.id);
              }}
              title="Close tab"
              data-od-id={`document-tab-close-${tab.id}`}
            >
              <X size={10} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
