import {mount} from 'svelte';
import '../../src/app.css';
import '../../src/lib/studio-visual.css';
import Fixture from './StudioParityFixture.svelte';
mount(Fixture,{target:document.getElementById('app')!});
