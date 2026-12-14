import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  ConfirmModal,
  Countdown,
  DataTable,
  EmptyState,
  ProgressBar,
  StatCard,
  WingBadge,
} from "./ui";

describe("shared UI components", () => {
  it("StatCard renders label and value", () => {
    render(<StatCard label="Students" value={42} hint="active" />);
    expect(screen.getByText("Students")).toBeTruthy();
    expect(screen.getByText("42")).toBeTruthy();
    expect(screen.getByText("active")).toBeTruthy();
  });

  it("EmptyState renders title and hint", () => {
    render(<EmptyState title="Nothing here" hint="Try again later" />);
    expect(screen.getByText("Nothing here")).toBeTruthy();
    expect(screen.getByText("Try again later")).toBeTruthy();
  });

  it("ConfirmModal closes on Escape and confirms on click", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmModal open title="Publish?" message="Students will see marks." onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(screen.getByText("Publish?")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("DataTable search filters rows", () => {
    const rows = [
      { name: "Asha", score: "80" },
      { name: "Bala", score: "60" },
    ];
    render(<DataTable columns={[{ key: "name", label: "Name" }, { key: "score", label: "Score" }]} rows={rows} searchKey="name" />);
    expect(screen.getByText("Asha")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Search name/i), { target: { value: "bal" } });
    expect(screen.queryByText("Asha")).toBeNull();
    expect(screen.getByText("Bala")).toBeTruthy();
  });

  it("ProgressBar exposes aria value", () => {
    render(<ProgressBar value={42} label="Attendance" />);
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("42");
  });

  it("Countdown renders mm:ss", () => {
    const future = new Date(Date.now() + 90_000).toISOString();
    render(<Countdown to={future} />);
    expect(screen.getByText(/^\d{2}:\d{2}$/)).toBeTruthy();
  });

  it("WingBadge labels wings consistently", () => {
    const { rerender } = render(<WingBadge wing="junior" />);
    expect(screen.getByText("Junior (HSC)")).toBeTruthy();
    rerender(<WingBadge wing="ug" />);
    expect(screen.getByText("UG")).toBeTruthy();
    rerender(<WingBadge wing={null} />);
    expect(screen.queryByText("UG")).toBeNull();
  });
});
