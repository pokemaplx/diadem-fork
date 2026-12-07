import { m } from "@/lib/paraglide/messages";
import { mAlignment, mGeneration, mType } from "@/lib/services/ingameLocale";
import { getMasterPokemon } from "@/lib/services/masterfile";
import type { PokemonVisual } from "@/lib/types/mapObjectData/pokemon";
import type { FuzzySearcher, HighlightRanges } from "@nozbe/microfuzz";

export type PokemonMatches<T> = Map<T, HighlightRanges | undefined>;

const regions = ["alola", "galar", "hisui", "paldea"];

// lowercase and without accents, so "lendario" finds "Lendário"
const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

function withFamilies<T extends PokemonVisual>(list: T[], matches: PokemonMatches<T>, seeds: T[]) {
	const families = new Set(seeds.map((p) => getMasterPokemon(p.pokemon_id)?.family));
	const result = new Map(matches);
	for (const pokemon of list) {
		const family = getMasterPokemon(pokemon.pokemon_id)?.family;
		if (family && families.has(family) && !result.has(pokemon)) result.set(pokemon, undefined);
	}
	return result;
}

/**
 * One term: a dex number or range, generation, type, class, shadow, mega or regional form.
 * Anything else is a fuzzy name search; its scattered-letter matches are collected in `loose`
 * when better ones exist, as they are too vague to pull in their whole family.
 */
function matchTerm<T extends PokemonVisual>(
	list: T[],
	term: string,
	fuzzy: FuzzySearcher<T>,
	loose: Set<T>
): PokemonMatches<T> {
	const range = term.match(/^#?(\d+)(?:\s*-\s*(\d+))?$/);
	const generation = term.match(/^gen(?:eration)?\s*(\d+)$/)?.[1];
	const type = Array.from({ length: 18 }, (_, i) => normalize(mType(i + 1))).indexOf(term) + 1;
	const region = regions.find((r) => term.startsWith(r));

	const exact = list.filter((pokemon) => {
		const id = pokemon.pokemon_id;
		if (range) return id >= Number(range[1]) && id <= Number(range[2] ?? range[1]);

		const base = getMasterPokemon(id);
		const master = getMasterPokemon(id, pokemon.form, pokemon.temp_evolution_id);
		if (!base || !master) return false;
		if (generation) return base.generation === Number(generation);
		if (type) return master.types.includes(type);

		return (
			normalize(mGeneration(base.generation)) === term ||
			(base.legendary && term === normalize(m.pokemon_class_1())) ||
			(base.mythical && term === normalize(m.pokemon_class_2())) ||
			(base.ultraBeast && term === normalize(m.pokemon_class_3())) ||
			(pokemon.alignment === 1 && term === normalize(mAlignment(1))) ||
			(Boolean(pokemon.temp_evolution_id) && term === "mega") ||
			(region !== undefined &&
				Boolean(pokemon.form) &&
				getMasterPokemon(id, pokemon.form)?.name.toLowerCase().startsWith(region))
		);
	});

	if (exact.length > 0 || range || generation || type) {
		return new Map(exact.map((pokemon) => [pokemon, undefined]));
	}

	const results = fuzzy(term);
	if (results.some((r) => r.score <= 2)) {
		for (const { item, score } of results) if (score > 2) loose.add(item);
	}
	return new Map(results.map(({ item, matches }) => [item, matches[0] ?? undefined]));
}

/**
 * Search a list of Pokémon.
 *  - "a, b" lists matches of a or b
 *  - "a & b" lists matches of both
 *  - "!a" excludes a, "+a" also lists the evolution families of a
 * @returns the matches with their name highlights, or null if the query is empty
 */
export function searchPokemon<T extends PokemonVisual>(
	list: T[],
	query: string,
	fuzzy: FuzzySearcher<T>,
	family: boolean = false
): PokemonMatches<T> | null {
	let included: PokemonMatches<T> | undefined;
	const excluded = new Set<T>();
	const firm = new Set<T>();

	for (const group of normalize(query).split(",")) {
		let result: PokemonMatches<T> | undefined;
		let isExclusion = false;

		for (const factor of group.split("&")) {
			const [, flags, term] = factor.trim().match(/^([!+\s]*)(.*)$/) ?? [];
			if (!term) continue;

			const loose = new Set<T>();
			let matches = matchTerm(list, term, fuzzy, loose);
			const seeds = [...matches.keys()].filter((p) => !loose.has(p));
			for (const pokemon of seeds) firm.add(pokemon);
			if (flags.includes("+")) matches = withFamilies(list, matches, seeds);

			if (flags.includes("!") && !group.includes("&")) {
				isExclusion = true;
			} else if (flags.includes("!")) {
				const negated = matches;
				matches = new Map(list.filter((p) => !negated.has(p)).map((p) => [p, undefined]));
			}

			const previous: PokemonMatches<T> | undefined = result;
			result = previous
				? new Map(
						[...previous]
							.filter(([p]) => matches.has(p))
							.map(([p, ranges]) => [p, ranges ?? matches.get(p)])
					)
				: matches;
		}

		if (!result) continue;
		if (isExclusion) {
			for (const pokemon of result.keys()) excluded.add(pokemon);
		} else {
			included = new Map([...result, ...(included ?? [])]);
		}
	}

	if (!included && excluded.size === 0) return null;

	// a query of only exclusions starts from the whole list
	let matches: PokemonMatches<T> = included ?? new Map(list.map((p) => [p, undefined]));
	if (family && included) {
		matches = withFamilies(
			list,
			matches,
			[...matches.keys()].filter((p) => firm.has(p))
		);
	}
	for (const pokemon of excluded) matches.delete(pokemon);
	return matches;
}
