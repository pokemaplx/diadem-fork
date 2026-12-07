import { searchPokemon } from "@/lib/features/filters/pokemonSearch";
import type { PokemonVisual } from "@/lib/types/mapObjectData/pokemon";
import { describe, expect, it, vi } from "vitest";

const master = (name: string, family: number, generation: number, types: number[], extra = {}) => ({
	name,
	family,
	generation,
	types,
	legendary: false,
	mythical: false,
	ultraBeast: false,
	forms: {} as Record<string, unknown>,
	tempEvos: {} as Record<string, unknown>,
	...extra
});

const pokemon: Record<number, ReturnType<typeof master>> = {
	4: master("Charmander", 4, 1, [10]),
	6: master("Charizard", 4, 1, [10, 3]),
	25: master("Pikachu", 25, 1, [13]),
	37: master("Vulpix", 37, 1, [10]),
	133: master("Eevee", 133, 1, [1]),
	136: master("Flareon", 133, 1, [10]),
	150: master("Mewtwo", 150, 1, [14], { legendary: true }),
	155: master("Cyndaquil", 155, 2, [10]),
	197: master("Umbreon", 133, 2, [17])
};
pokemon[37].forms[56] = master("Alola", 37, 1, [15]);
pokemon[6].tempEvos[2] = master("Mega Charizard X", 4, 1, [10, 16]);

vi.mock("@/lib/paraglide/messages", () => ({
	m: {
		pokemon_class_1: () => "Lendário",
		pokemon_class_2: () => "Mythic",
		pokemon_class_3: () => "Ultra Beast"
	}
}));
vi.mock("@/lib/services/ingameLocale", () => ({
	mType: (id: number) => ({ 1: "Normal", 10: "Fogo", 13: "Electric", 17: "Dark" })[id] ?? "",
	mGeneration: (id: number) => ({ 1: "Kanto", 2: "Johto" })[id] ?? "",
	mAlignment: () => "Shadow"
}));
vi.mock("@/lib/services/masterfile", () => ({
	getMasterPokemon: (id: number, form?: number, tempEvo?: number) =>
		(tempEvo && pokemon[id]?.tempEvos[tempEvo]) || (form && pokemon[id]?.forms[form]) || pokemon[id]
}));

const list: PokemonVisual[] = [
	...Object.keys(pokemon).map((id) => ({ pokemon_id: Number(id), form: 0 })),
	{ pokemon_id: 37, form: 56 },
	{ pokemon_id: 6, form: 0, temp_evolution_id: 2 },
	{ pokemon_id: 150, form: 0, alignment: 1 }
];

const label = (p: PokemonVisual) =>
	`${p.pokemon_id}${p.form ? "a" : ""}${p.temp_evolution_id ? "m" : ""}${p.alignment ? "s" : ""}`;
const names = (p: PokemonVisual) => pokemon[p.pokemon_id].name.toLowerCase();
// "eevee" also matches Charmander loosely, like scattered letters do in the real searcher
const fuzzy = (query: string) =>
	list
		.filter((item) => names(item).includes(query) || (query === "eevee" && item.pokemon_id === 4))
		.map(
			(item) =>
				({
					item,
					score: names(item).includes(query) ? 1 : 3,
					matches: [[[0, query.length - 1]]]
				}) as any
		);

function search(query: string, family = false) {
	const result = searchPokemon(list, query, fuzzy, family);
	return result && [...result.keys()].map(label).sort();
}

describe("searchPokemon", () => {
	it("returns null for an empty query", () => {
		expect(search("")).toBeNull();
		expect(search(" , ")).toBeNull();
		expect(search("!")).toBeNull();
	});

	it("matches names fuzzily and keeps their highlights", () => {
		const result = searchPokemon(list, "eevee", fuzzy)!;
		expect([...result.keys()].map(label)).toEqual(["4", "133"]);
		expect(result.get(list[4])).toEqual([[0, 4]]);
	});

	it("matches dex numbers and ranges", () => {
		expect(search("25")).toEqual(["25"]);
		expect(search("#133")).toEqual(["133"]);
		expect(search("133-155")).toEqual(["133", "136", "150", "150s", "155"]);
		expect(search("999")).toEqual([]);
	});

	it("matches generations by number and name", () => {
		expect(search("gen2")).toEqual(["155", "197"]);
		expect(search("generation 2")).toEqual(["155", "197"]);
		expect(search("johto")).toEqual(["155", "197"]);
		expect(search("gen9")).toEqual([]);
	});

	it("matches types using the form's or temp evolution's typing", () => {
		expect(search("fogo")).toEqual(["136", "155", "37", "4", "6", "6m"]);
		expect(search("dark")).toEqual(["197"]);
	});

	it("matches classes, shadows, megas and regional forms", () => {
		expect(search("lendário")).toEqual(["150", "150s"]);
		expect(search("shadow")).toEqual(["150s"]);
		expect(search("mega")).toEqual(["6m"]);
		expect(search("alolan")).toEqual(["37a"]);
	});

	it("ignores case and accents", () => {
		expect(search("Lendario")).toEqual(["150", "150s"]);
		expect(search("LENDÁRIO & FOGO")).toEqual([]);
		expect(search("fógo & gen2")).toEqual(["155"]);
	});

	it("unions comma-separated terms", () => {
		expect(search("25, dark, #4")).toEqual(["197", "25", "4"]);
	});

	it("intersects terms joined with &", () => {
		expect(search("fogo & gen2")).toEqual(["155"]);
		expect(search("fogo & !gen1")).toEqual(["155"]);
		expect(search("pikachu, fogo & gen2")).toEqual(["155", "25"]);
	});

	it("excludes terms prefixed with !", () => {
		expect(search("gen2, !dark")).toEqual(["155"]);
		expect(search("!gen1")).toEqual(["155", "197"]);
	});

	it("lists evolution families with + or the family option", () => {
		// Charmander only matches loosely, so Charizard is not pulled in
		expect(search("+eevee")).toEqual(["133", "136", "197", "4"]);
		expect(search("+eevee, 25")).toEqual(["133", "136", "197", "25", "4"]);
		expect(search("eevee", true)).toEqual(["133", "136", "197", "4"]);
		expect(search("+eevee, !flareon, !4")).toEqual(["133", "197"]);
		expect(search("+fogo & gen2")).toEqual(["155", "197"]);
		expect(search("!+eevee & gen1")).toEqual(["150", "150s", "25", "37", "37a", "6", "6m"]);
	});
});
