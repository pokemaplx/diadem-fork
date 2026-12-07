<script lang="ts">
	import PokemonSelect from "@/components/menus/filters/filterset/multiselect/PokemonSelect.svelte";
	import * as m from "@/lib/paraglide/messages";
	import PokemonSearchBar from "@/components/menus/filters/filterset/multiselect/PokemonSearchBar.svelte";
	import type { PokemonVisual } from "@/lib/types/mapObjectData/pokemon";
	import { slide } from "svelte/transition";

	type Boss = PokemonVisual & { level: number };

	let {
		bosses,
		selected,
		onselect,
		getLevelTitle
	}: {
		bosses: Boss[];
		selected: PokemonVisual[];
		onselect: (pokemon: PokemonVisual, isSelected: boolean) => void;
		getLevelTitle: (level: number) => string;
	} = $props();

	let query: string = $state("");
	let family: boolean = $state(false);

	const uniqueLevels = $derived([...new Set(bosses.map((b) => b.level))].sort((a, b) => a - b));
</script>

<PokemonSearchBar bind:query bind:family />

<div class="space-y-5 mt-2">
	{#if !query && selected.length > 0}
		<div transition:slide={{ duration: 90 }}>
			<PokemonSelect
				pokemonList={selected}
				{selected}
				{onselect}
				title={m.pokemon_picker_selected()}
			/>
		</div>
	{/if}

	{#each uniqueLevels as level (level)}
		<PokemonSelect
			pokemonList={bosses.filter((b) => b.level === level)}
			{selected}
			{onselect}
			{query}
			{family}
			searchList={bosses}
			title={getLevelTitle(level)}
			onbulk={(list, isSelected) => list.forEach((pokemon) => onselect(pokemon, isSelected))}
		/>
	{/each}
</div>
