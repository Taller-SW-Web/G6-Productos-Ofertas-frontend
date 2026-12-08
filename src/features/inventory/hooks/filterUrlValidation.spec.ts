import { describe, expect, it } from "vitest";
import { normalizeCategoryId } from "../mappings/catalogMappings";
import {
  pruneInvalidFilterParams,
  resolveUrlFilterOption,
} from "../services/filterUrlValidation";

describe("UX-P2-04: validación de filtros restaurados desde URL", () => {
  it("acepta opciones vigentes, normaliza alias válidos y descarta parámetros desconocidos u obsoletos", () => {
    const validCategories = ["CALZADO", "ROPA_DEPORTIVA", "ACCESORIOS"];

    expect(
      resolveUrlFilterOption("CALZADO", validCategories, false, undefined, normalizeCategoryId),
    ).toBe("CALZADO");
    expect(
      resolveUrlFilterOption("Calzado", validCategories, false, undefined, normalizeCategoryId),
    ).toBe("CALZADO");
    expect(
      resolveUrlFilterOption("categoria-obsoleta", validCategories, false, undefined, normalizeCategoryId),
    ).toBe("all");
  });

  it("conserva el parámetro pendiente mientras el catálogo carga o si falló su lectura", () => {
    expect(resolveUrlFilterOption("CALZADO", [], true)).toBe("CALZADO");
    expect(resolveUrlFilterOption("CALZADO", [], false, "No se pudo cargar categorías")).toBe(
      "CALZADO",
    );
  });

  it("elimina de URLSearchParams solo los parámetros resueltos como inválidos y conserva el resto", () => {
    const params = new URLSearchParams(
      "category=obsoleta&brand=INKA_ATHLETICS&locationId=LOC-404&status=OTRO&search=Medias",
    );

    const next = pruneInvalidFilterParams(params, {
      category: "all",
      brand: "INKA_ATHLETICS",
      locationId: "all",
      status: "all",
    });

    expect(next?.toString()).toBe("brand=INKA_ATHLETICS&search=Medias");
    expect(
      pruneInvalidFilterParams(new URLSearchParams("brand=INKA_ATHLETICS"), {
        brand: "INKA_ATHLETICS",
      }),
    ).toBeNull();
  });
});
