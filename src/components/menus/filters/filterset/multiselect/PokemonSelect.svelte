<script lang="ts">
	import { mGeneration, mPokemon, mType } from "@/lib/services/ingameLocale";
	import { getMasterPokemon } from "@/lib/services/masterfile";
	import { resize } from "@/lib/services/assets";
	import { getIconPokemon } from "@/lib/services/uicons.svelte.js";
	import type { PokemonVisual } from "@/lib/types/mapObjectData/pokemon";
	import { m } from "@/lib/paraglide/messages";
	import { tick } from "svelte";
	import { slide } from "svelte/transition";
	import type { HighlightRanges } from "@nozbe/microfuzz";
	import { createFuzzySearch, highlightSearchMatches } from "@/lib/services/search.svelte.js";
	import MultiSelect from "@/components/menus/filters/filterset/multiselect/MultiSelect.svelte";
	import MultiSelectItem from "@/components/menus/filters/filterset/multiselect/MultiSelectItem.svelte";
	import Button from "@/components/ui/input/Button.svelte";
	import { ListChecks, ListX } from "@lucide/svelte";

	let {
		pokemonList,
		selected,
		onselect,
		onbulk = undefined,
		title,
		query = $bindable(undefined),
		family = false
	}: {
		pokemonList: PokemonVisual[];
		selected: PokemonVisual[];
		onselect: (pokemon: PokemonVisual, isSelected: boolean) => void;
		// acts on everything listed, not just the rendered page
		onbulk?: (pokemon: PokemonVisual[], isSelected: boolean) => void;
		title: string;
		query?: string;
		// also list the evolution families of the matches
		family?: boolean;
	} = $props();

	const searchable = $derived(query !== undefined);
	const searcher = $derived(
		searchable
			? createFuzzySearch(pokemonList, { getText: (p: PokemonVisual) => [mPokemon(p)] })
			: undefined
	);
	const selectedValues = $derived(new Set(selected.map(getKey)));
	const PAGE_SIZE = 60;
	let visibleCount = $derived.by(() => {
		query;
		return PAGE_SIZE;
	});

	function getKey(p: PokemonVisual) {
		return `${p.pokemon_id}-${p.form}-${p.temp_evolution_id}-${p.alignment}-${p.bread_mode}-${p.gender}-${p.costume}`;
	}

	function comparePokemonVisual(a: PokemonVisual, b: PokemonVisual): number {
		return (
			a.pokemon_id - b.pokemon_id ||
			(a.form ?? 0) - (b.form ?? 0) ||
			(a.temp_evolution_id ?? 0) - (b.temp_evolution_id ?? 0) ||
			(a.costume ?? 0) - (b.costume ?? 0)
		);
	}

	// comma-separated terms, each a dex number, generation, type or (fuzzy) name
	let results = $derived.by(() => {
		const terms = (query ?? "")
			.split(",")
			.map((t) => t.trim().toLowerCase())
			.filter(Boolean);
		if (!searcher || terms.length === 0) return null;

		const types = Array.from({ length: 18 }, (_, i) => mType(i + 1).toLowerCase());
		const found = new Map<string, { item: PokemonVisual; ranges?: HighlightRanges }>();
		for (const term of terms) {
			const dex = /^#?\d+$/.test(term) ? Number(term.replace("#", "")) : undefined;
			const generation = Number(term.match(/^gen(?:eration)?\s*(\d+)$/)?.[1]);
			const type = types.indexOf(term) + 1;

			const exact = pokemonList.filter((p) => {
				if (dex !== undefined) return p.pokemon_id === dex;

				const master = getMasterPokemon(p.pokemon_id, p.form, p.temp_evolution_id);
				if (!master) return false;
				if (type) return master.types.includes(type);
				return (
					master.generation === generation || mGeneration(master.generation).toLowerCase() === term
				);
			});

			for (const item of exact) found.set(getKey(item), found.get(getKey(item)) ?? { item });
			if (exact.length > 0 || dex !== undefined || type || !isNaN(generation)) continue;

			for (const { item, matches } of searcher(term)) {
				found.set(getKey(item), { item, ranges: matches[0] ?? undefined });
			}
		}

		if (family) {
			const families = new Set(
				[...found.values()].map(({ item }) => getMasterPokemon(item.pokemon_id)?.family)
			);
			for (const item of pokemonList) {
				const itemFamily = getMasterPokemon(item.pokemon_id)?.family;
				if (itemFamily && families.has(itemFamily) && !found.has(getKey(item))) {
					found.set(getKey(item), { item });
				}
			}
		}

		return found;
	});

	let sortedList = $derived(
		(results ? [...results.values()].map((r) => r.item) : [...pokemonList]).sort(
			comparePokemonVisual
		)
	);
	const unpicked = $derived(sortedList.filter((p) => !selectedValues.has(getKey(p))).length);
</script>

{#if sortedList.length > 0}
	<div transition:slide={{ duration: 90 }}>
		<div class="flex items-center justify-between gap-2 mb-2">
			<h2 class="font-semibold ml-0.5">
				{title}
			</h2>

			{#if onbulk}
				<Button
					type="button"
					variant="ghost"
					size="sm"
					class="h-7 px-2 text-xs"
					onclick={() => onbulk(sortedList, unpicked > 0)}
				>
					{#if unpicked > 0}
						<ListChecks class="size-3.5" />
						{m.select_all_count({ count: unpicked })}
					{:else}
						<ListX class="size-3.5" />
						{m.deselect_all_count({ count: sortedList.length })}
					{/if}
				</Button>
			{/if}
		</div>

		<MultiSelect>
			{#each sortedList.slice(0, visibleCount) as pokemon (getKey(pokemon))}
				{@const key = getKey(pokemon)}
				{@const name = mPokemon(pokemon)}
				{@const isSelected = selectedValues.has(key)}

				<MultiSelectItem
					{isSelected}
					onclick={(value) => {
						onselect(pokemon, value);
					}}
				>
					<img
						class="size-8"
						alt={name}
						src={resize(getIconPokemon(pokemon), { width: 64 })}
						loading="lazy"
					/>
					<div class="grow text-center align-middle flex items-center px-1">
						<span class="h-fit" {@attach highlightSearchMatches(results?.get(key)?.ranges)}>
							{name}
						</span>
					</div>
				</MultiSelectItem>
			{/each}
		</MultiSelect>
		{#if visibleCount < sortedList.length}
			<Button
				type="button"
				variant="outline"
				size="sm"
				class="mt-2 w-full"
				onclick={async (event) => {
					const grid = event.currentTarget.previousElementSibling;
					const firstNewIndex = visibleCount;
					visibleCount += PAGE_SIZE;
					await tick();
					grid?.querySelectorAll("button")[firstNewIndex]?.focus();
				}}
				{@attach (button: HTMLElement) => {
					const observer = new IntersectionObserver((entries) => {
						if (
							entries.some((entry) => entry.isIntersecting) &&
							document.activeElement !== button
						) {
							visibleCount += PAGE_SIZE;
						}
					});
					observer.observe(button);
					return () => observer.disconnect();
				}}
			>
				{m.pokemon_picker_show_more()}
			</Button>
		{/if}
	</div>
{/if}
