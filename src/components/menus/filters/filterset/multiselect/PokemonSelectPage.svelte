<script lang="ts" generics="Data extends Record<string, any>">
	import PokemonSelect from "@/components/menus/filters/filterset/multiselect/PokemonSelect.svelte";
	import * as m from "@/lib/paraglide/messages";
	import SearchBar from "@/components/ui/input/SearchBar.svelte";
	import type { PokemonVisual } from "@/lib/types/mapObjectData/pokemon";
	import type { Pokemon } from "@/lib/features/filters/filtersets";
	import { slide } from "svelte/transition";
	import Button from "@/components/ui/input/Button.svelte";
	import { Network } from "@lucide/svelte";

	type PokemonKey = {
		[K in keyof Data]: Data[K] extends Pokemon[] | undefined ? K : never;
	}[keyof Data];

	let {
		data,
		attribute,
		pokemonList,
		selectedPokemonList
	}: {
		data: Data;
		attribute: PokemonKey & string;
		pokemonList: PokemonVisual[];
		selectedPokemonList?: PokemonVisual[];
	} = $props();

	let query: string = $state("");
	let family: boolean = $state(false);
	let selected = $derived(selectedPokemonList ?? data[attribute] ?? []);

	function onselect(pokemon: PokemonVisual, isSelected: boolean) {
		if (!isSelected) {
			data[attribute] = data[attribute]?.filter(
				(p: { pokemon_id: number; form: number }) =>
					p.pokemon_id !== pokemon.pokemon_id || p.form !== pokemon.form
			);
		} else {
			if (!data[attribute]) data[attribute] = [] as any;
			data[attribute].push({
				pokemon_id: pokemon.pokemon_id,
				form: pokemon.form ?? 0
			});
		}

		if (data[attribute]?.length === 0) delete data[attribute];
	}
</script>

<div class="flex items-center gap-2 mb-2 mt-1">
	<SearchBar placeholder={m.search_placeholder_pokemon()} bind:query />
	<Button
		type="button"
		variant={family ? "secondary" : "outline"}
		class="px-3 shrink-0"
		aria-pressed={family}
		onclick={() => (family = !family)}
	>
		<Network class="size-4" />
		{m.pokemon_picker_family()}
	</Button>
</div>

<div class="space-y-5 mt-2">
	{#if !query && data[attribute]}
		<div transition:slide={{ duration: 90 }}>
			<PokemonSelect
				pokemonList={selected}
				{selected}
				{onselect}
				title={m.pokemon_picker_selected()}
			/>
		</div>
	{/if}

	<PokemonSelect
		{pokemonList}
		{selected}
		{onselect}
		{query}
		{family}
		title={m.pokemon_picker_available()}
		onbulk={(list, isSelected) => {
			const key = (p: { pokemon_id: number; form?: number }) => `${p.pokemon_id}:${p.form ?? 0}`;
			const current: Pokemon[] = data[attribute] ?? [];
			const listed = new Set(list.map(key));
			const next = current.filter((p) => !listed.has(key(p)));
			if (isSelected) {
				next.push(...list.map((p) => ({ pokemon_id: p.pokemon_id, form: p.form ?? 0 })));
			}

			if (next.length > 0) {
				data[attribute] = next as Data[typeof attribute];
			} else {
				delete data[attribute];
			}
		}}
	/>
</div>
