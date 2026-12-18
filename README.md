# Forest Archer

A pixel-art survival game with desktop keyboard controls and mobile touch controls.

Run `python3 -m http.server 8000` from this directory and open [localhost:8000](http://localhost:8000).
You can also open `index.html` directly.
The game has no build step or runtime dependencies.

Rotate a small touch screen to landscape to play.
The game fills the landscape viewport above the controls.
When your browser supports fullscreen, the game enters it on rotation if a recent tap allows it, or on your first tap in landscape.
Use **Exit fullscreen** below the canvas to return to the browser view.
The game pauses in portrait and resumes when you rotate back.
Tilt the stick sideways to move, up to jump, or diagonally up to do both.
Tap a hero in the center to switch, and use the attack and skill buttons on the right.

While both heroes are alive, switch between **Archer** (1) and **Mage** (2) without resetting your score.
Use **Left** and **Right** to move, **Up** to jump, and **Space** to fire an arrow or cast a fireball in the direction you face.
As the archer, tap **F** for Cluster Shot.
After a 0.56-second draw, the arrow kills the first zombie it hits and releases three charges that explode in sequence.
As the mage, tap **F** for Blue Thunderclap.
The bolt instantly kills the nearest visible zombie when it lands after 0.85 seconds.
The second flash is visual only.
Both skills deal 50% of maximum health to each other zombie within 72 pixels of the target and stagger survivors for 0.3 seconds.
Cluster Shot tracks those neighbors and applies the damage once per beast when its charge lands.
A half-full orange bar marks a wounded zombie that another shockwave can finish.
You can move and jump while casting.
Tap **Space** once to draw or charge, then release automatically after 150 ms.
Tap again during the animation to queue one more attack.
Switching heroes cancels any attack that has not fired yet.
Zombies stagger and collapse when struck by an arrow.
Fireballs explode on contact and leave drifting embers.
Zombies arrive in packs of three.
Normal arrows and fireballs each kill one zombie on contact.
When a zombie raises its arm, jump, back away or defeat it before the swipe lands.
Each hero starts with 100 HP and loses 20 HP per connected swipe.
Each defeated zombie has a 30% chance to drop a red potion that lasts 20 seconds.
Walk over it to restore up to 40 HP to the active hero.
A hero at full health leaves it for the other hero.
Switching heroes preserves their separate health totals.
After a hero falls, continue with the survivor to keep your score or press **R** to restart with full health and zero kills.
The run ends when both heroes fall.
