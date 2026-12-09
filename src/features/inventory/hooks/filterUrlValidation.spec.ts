import { describe, expect, it } from "vitest";
import { normalizeCategoryId } from "../mappings/catalogMappings";
import {
  evaluateUrlFilter,
  pruneEvaluatedFilterParams,
  withPendingSelectOption,
} from "../services/filterUrlValidation";

describe("UX-P2-04: evaluación y aislamiento de filtros restaurados desde URL", () => {
  it("nunca envía al repositorio un identificador no comprobado durante carga o fallo del catálogo", () => {
    const loadingState = evaluateUrlFilter("categoria-arbitraria", [], true);
    expect(loadingState).toMatchObject({
      displayValue: "categoria-arbitraria",
      effectiveValue: "all",
      pendingValidation: true,
      blockedByError: false,
      shouldPrune: false,
      valid: false,
    });

    const errorState = evaluateUrlFilter(
      "CALZADO",
      [],
      false,
      "No se pudo cargar categorías",
      normalizeCategoryId,
    );
    expect(errorState).toMatchObject({
      displayValue: "CALZADO",
      effectiveValue: "CALZADO",
      pendingValidation: false,
      blockedByError: true,
      shouldPrune: false,
      valid: false,
    });
    expect(errorState.effectiveValue).not.toBe("all");
  });

  it("conserva opciones pendientes en los selectores sin duplicarlas cuando ya existen", () => {
    const base = [{ value: "all", label: "Todas" }, { value: "ALM-CEN", label: "Central" }];
    expect(withPendingSelectOption(base, "ALM-CEN")).toEqual(base);
    expect(withPendingSelectOption(base, "ALT-LOC-01")).toEqual([
      ...base,
      { value: "ALT-LOC-01", label: "ALT-LOC-01" },
    ]);
  });

  it("acepta opciones vigentes, normaliza alias válidos y marca obsoletos para limpieza", () => {
    const validCategories = ["CALZADO", "ROPA_DEPORTIVA", "ACCESORIOS"];

    expect(
      evaluateUrlFilter("CALZADO", validCategories, false, undefined, normalizeCategoryId),
    ).toMatchObject({
      displayValue: "CALZADO",
      effectiveValue: "CALZADO",
      pendingValidation: false,
      shouldPrune: false,
      valid: true,
    });

    expect(
      evaluateUrlFilter("Calzado", validCategories, false, undefined, normalizeCategoryId),
    ).toMatchObject({
      displayValue: "CALZADO",
      effectiveValue: "CALZADO",
      shouldPrune: true,
      valid: true,
    });

    expect(
      evaluateUrlFilter("categoria-obsoleta", validCategories, false, undefined, normalizeCategoryId),
    ).toMatchObject({
      displayValue: "all",
      effectiveValue: "all",
      shouldPrune: true,
      valid: false,
    });
  });

  it("limpia filtros inválidos y reinicia `pagina` solo cuando cambió el conjunto efectivo", () => {
    const params = new URLSearchParams(
      "locationId=LOC-404&status=OTRO&pagina=3&search=Medias",
    );

    const next = pruneEvaluatedFilterParams(
      params,
      {
        locationId: evaluateUrlFilter("LOC-404", ["ALM-CEN"], false),
        status: evaluateUrlFilter("OTRO", ["DISPONIBLE"], false),
      },
      { resetPageOnChange: true },
    );

    expect(next?.toString()).toBe("search=Medias");

    expect(
      pruneEvaluatedFilterParams(
        new URLSearchParams("locationId=ALM-CEN&pagina=2"),
        {
          locationId: evaluateUrlFilter("ALM-CEN", ["ALM-CEN"], false),
        },
        { resetPageOnChange: true },
      ),
    ).toBeNull();
  });
});
