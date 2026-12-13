import {
  MousePointer2,
  Pencil,
  Hexagon,
  Move,
  Undo2,
  Check,
} from "lucide-react";
import type { DrawingTool } from "../types/geometry";
import { ActionMenu } from "./ActionMenu";

interface ToolbarProps {
  readonly activeTool: DrawingTool;
  readonly polygonDraftCount: number;
  readonly hasLineDraft: boolean;
  readonly canUndo: boolean;
  readonly hasSelection: boolean;
  readonly hasDrawing: boolean;
  readonly onToolChange: (tool: DrawingTool) => void;
  readonly onFinishPolygon: () => void;
  readonly onCancelDraft: () => void;
  readonly onUndo: () => void;
  readonly onDelete: () => void;
  readonly onClear: () => void;
}

const toolItems: readonly {
  tool: DrawingTool;
  label: string;
  shortcut: string;
  icon: typeof MousePointer2;
}[] = [
  { tool: "select", label: "Select", shortcut: "V", icon: MousePointer2 },
  { tool: "line", label: "Line", shortcut: "L", icon: Pencil },
  { tool: "polygon", label: "Polygon", shortcut: "P", icon: Hexagon },
  { tool: "window", label: "Move window", shortcut: "W", icon: Move },
];

export function Toolbar({
  activeTool,
  polygonDraftCount,
  hasLineDraft,
  canUndo,
  hasSelection,
  hasDrawing,
  onToolChange,
  onFinishPolygon,
  onCancelDraft,
  onUndo,
  onDelete,
  onClear,
}: ToolbarProps) {
  return (
    <div className="toolbar tool-rail" aria-label="Drawing tools">
      <div
        className="tool-group"
        role="toolbar"
        aria-label="Select a drawing tool"
      >
        {toolItems.map(({ tool, label, shortcut, icon: Icon }) => (
          <button
            className={`tool-button ${activeTool === tool ? "is-active" : ""}`}
            key={tool}
            type="button"
            aria-label={`${label} tool`}
            aria-pressed={activeTool === tool}
            aria-keyshortcuts={shortcut.toLowerCase()}
            data-tooltip={`${label} · ${shortcut}`}
            onClick={() => onToolChange(tool)}
          >
            <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="toolbar-spacer" />
      {activeTool === "line" && (
        <span className="tool-hint">Click two points to place a line</span>
      )}
      {activeTool === "polygon" && (
        <span className="tool-hint">
          {polygonDraftCount} vertices · click to add
        </span>
      )}

      {activeTool === "polygon" && polygonDraftCount >= 3 && (
        <button
          className="button button-primary button-compact"
          type="button"
          onClick={onFinishPolygon}
        >
          <Check size={16} aria-hidden="true" />
        </button>
      )}
      {((activeTool === "line" && hasLineDraft) ||
        (activeTool === "polygon" && polygonDraftCount > 0)) && (
        <button
          className="icon-button"
          type="button"
          aria-label="Cancel drawing"
          title="Cancel drawing"
          onClick={onCancelDraft}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
      <button
        className="icon-button"
        type="button"
        aria-label="Undo last action"
        title="Undo"
        disabled={!canUndo}
        onClick={onUndo}
      >
        <Undo2 size={16} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <ActionMenu
        label="More drawing actions"
        className="toolbar-actions-trigger"
        items={[
          {
            label: "Delete selected object",
            disabled: !hasSelection,
            onSelect: onDelete,
          },
          {
            label: "Clear drawing",
            disabled: !hasDrawing,
            destructive: true,
            onSelect: onClear,
          },
        ]}
      />
    </div>
  );
}
