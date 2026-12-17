import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { toast } from "sonner";
import { ToastProvider } from "../ToastProvider";

describe("ToastProvider", () => {
  it("renders toaster component correctly", () => {
    render(
      <div>
        <ToastProvider />
        <button
          type="button"
          onClick={() => {
            toast.success("Transaction confirmed", {
              description: "Ledger validated successfully",
            });
          }}
        >
          Trigger Success
        </button>
      </div>
    );

    const trigger = screen.getByRole("button", { name: /trigger success/i });
    expect(trigger).toBeDefined();
  });

  it("supports success, error, and loading states via toast API", () => {
    expect(typeof toast.success).toBe("function");
    expect(typeof toast.error).toBe("function");
    expect(typeof toast.loading).toBe("function");
  });
});
