import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { QuantityStepper } from "@/components/ui/quantity-stepper";

describe("QuantityStepper", () => {
  it("incrémente et décrémente dans les bornes", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <QuantityStepper value={1} onChange={onChange} inputId="qty-test" itemLabel="Tasse" min={1} max={3} />,
    );

    expect(screen.getByLabelText("Diminuer la quantité de Tasse")).toBeDisabled();
    expect(screen.getByRole("spinbutton", { name: "Quantité de Tasse" })).toHaveValue(1);

    await user.click(screen.getByLabelText("Augmenter la quantité de Tasse"));
    expect(onChange).toHaveBeenLastCalledWith(2);

    rerender(
      <QuantityStepper value={3} onChange={onChange} inputId="qty-test" itemLabel="Tasse" min={1} max={3} />,
    );
    expect(screen.getByLabelText("Augmenter la quantité de Tasse")).toBeDisabled();
    await user.click(screen.getByLabelText("Diminuer la quantité de Tasse"));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it("borne la saisie clavier", () => {
    const onChange = vi.fn();
    render(
      <QuantityStepper value={1} onChange={onChange} inputId="qty-test" itemLabel="Tasse" min={1} max={99} />,
    );
    const input = screen.getByRole("spinbutton", { name: "Quantité de Tasse" });
    fireEvent.change(input, { target: { value: "150" } });
    expect(onChange).toHaveBeenLastCalledWith(99);
    fireEvent.change(input, { target: { value: "0" } });
    expect(onChange).toHaveBeenLastCalledWith(1);
    fireEvent.change(input, { target: { value: "12" } });
    expect(onChange).toHaveBeenLastCalledWith(12);
  });
});
