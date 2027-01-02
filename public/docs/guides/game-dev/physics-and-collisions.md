---
title: "Physics and Collisions"
description: "Make objects fall, collide and rest, and give surfaces friction and bounce"
category: "game-dev"
position: 30
icon: "Box"
lastUpdated: "2026-12-30"
---

# Physics and collisions

Physics makes objects fall, hit each other and come to rest. This guide drops a 1 m cube onto a floor, then shows how to set friction and bounce.

A new object has no physics. You can see it, but it hangs in the air and everything passes through it. You add physics to an object with two components. A **ColliderComponent** gives the object a solid shape. A **RigidBodyComponent** makes it move under gravity and contacts. An object with a collider and no body stands still, and other objects collide with it. A floor is such an object.

| Object | Collider | Rigid body |
|---|---|---|
| A floor or a wall | yes | no |
| A crate that falls and can be pushed | yes | yes |
| A decoration that nothing touches | no | no |

**Before you start:** you need a level with a floor, which is an object that has a ColliderComponent. The pictures use a ground object named `Asphalt`. It is a cube at Position Y −0.5 with scale 2 × 0.005 × 2 and a box collider of half extents 200, 0.5, 200. The **half extents** of a box are half of its width, height and depth.

## 1. Create a cube

Open **Create > Cube** in the Level Editor.

![The Create menu](/docs/assets/physics/01-create-cube.webp)

## 2. Make it 1 m

The built-in cube mesh is 200 m at scale 1, so a scale of 0.005 makes it 1 m wide. Check that **Scale** is 0.005 on X, Y and Z, and set it if it is not. Editors up to version 0.3.3 create the cube at scale 1. Then set **Position Y** to 4, so that the cube starts above the floor.

![The cube scaled to one metre](/docs/assets/physics/02-cube-scaled.webp)

## 3. Add a rigid body

Press **+** beside **Components**, search for `rigid` and pick **RigidBodyComponent**. The list also shows `RigidbodyComponent` (lower-case b) and `RigidBody2DComponent`. Neither is the one used here, so check the spelling.

![Searching for the component](/docs/assets/physics/03-add-component.webp)

The component then appears on the cube.

![RigidBodyComponent added](/docs/assets/physics/04-rigidbody-added.webp)

## 4. Add a collider

The body needs a shape to touch the floor with. Press **+** again and add **ColliderComponent**. Its default is a box with half extents 0.5, which matches the 1 m cube.

![Collider added](/docs/assets/physics/05-collider-added.webp)

> **Object scale does not change a box, sphere, capsule, cylinder or cone collider unless you turn on Scale With Object.** While it is off, set the size of the collider in metres to match what you see. A convex hull or triangle mesh collider always takes the scale of its object.

If you scale an object after you gave it a collider, or a script scales it while the game runs, the two no longer match. Turn on **Scale With Object** under **Shape** of the collider to keep them together. The sizes and the centre of the collider are then in the units of the object instead of metres. The built-in cube is 200 m at scale 1, so its collider needs **Half Extents** of 100, 100, 100, and it fits the cube at every scale. If you turn the setting on and leave the half extents at 0.5, the collider of a cube scaled to 0.005 is only 5 mm wide.

A scale that differs between X, Y and Z can stretch a box, but a sphere stays a sphere. The table says what each shape does.

| Shape | On an uneven scale |
|---|---|
| Box | Follows each axis. If its own rotation is not a multiple of 90 degrees, the result is only close, because a leaning box would no longer be a box. |
| Sphere | Takes the largest of the three. |
| Capsule, cylinder, cone | The length takes the scale along the shape, and the radius takes the larger of the other two. The length of a capsule counts from tip to tip. |

The setting is off in every collider that you add and in levels saved before it existed, so nothing in them changes.

To change a size by eye, select the object in **Level Edit**. Its colliders have dots that you drag: each face of a box, the radius of a sphere, and the radius and length of a capsule, cylinder or cone. Dragging a face of a box leaves the opposite face where it is. Each drag is one undo step, and Escape cancels it. A mesh collider has no dots, because its size is that of its mesh.

You cannot judge the size of a collider from the object alone, so the editor draws it. Select an object and its collider appears in the viewport as orange lines. A selected object also shows the capsule of its CharacterControllerComponent, and its joints. A joint shows its two anchors (the points it holds together) and its axis in magenta. A hinge or a slider with limits shows in yellow how far the object can travel.

To draw the colliders and joints of every object, open **Project Settings**, choose **Physics** and then **Viewport**, and turn on **Show All Colliders**. Other solid colliders are then green, and **triggers** (colliders that report what enters them but block nothing) are blue. A mesh collider of more than 20,000 triangles is drawn as a box around it. You cannot drag the lines to resize a shape.

To see what the simulation is doing while the game runs, turn on **Show Physics Debug** on the same page. It draws a box around the bounds of every collider: green while its body is awake, blue once it is asleep, and grey if it never moves. Each point where two colliders touch is drawn as a red cross with a short line along the contact's normal, the direction in which the two push apart. The lines show in Play in Editor, in a running game and in a rendered movie, so turn the setting off before you package. At most 4,000 colliders and 4,000 contacts are drawn, and the log says once when some are left out.

## 5. Play

Press **Play in Editor**. The cube falls and rests with its centre at Y 0.5.

![The cube resting on the floor](/docs/assets/physics/06-play-cube-landed.webp)

Y 0.5 is half the height of the cube, so its underside is exactly on the floor. If the cube falls through the floor instead, the floor has no collider. If the cube does not fall, it has no rigid body.

## 6. Friction and bounce

How a surface slides and bounces is stored in a **physics material**, a `.physmat` file. The **Physics Material** setting of a collider names that file.

Double-click a `.physmat` file in the Files panel to open its editor. Start from a preset, then set **Friction** (how much the surface resists sliding), **Restitution** (bounce) and **Density** (mass for a given volume). Rubber, for example, has high friction and high restitution, so it grips a slope and jumps back when it lands. Ice has almost no friction. Watch the Bounce and Slope previews, then press **Save**. To use the material, select the cube and choose the file under **Physics Material** of its collider.

![The physics material editor with asphalt](/docs/assets/physics/07-physics-material.webp)

## 7. Set a speed from a script

A script can give an object a speed directly, for example to launch a ball or to throw the player off a launch pad. Which value it sets depends on what moves the object:

- **A rigid body**: set `linear_velocity` (metres per second) or `angular_velocity` (radians per second) of its RigidBodyComponent.
- **A character**: set `vertical_velocity` of its CharacterControllerComponent, in metres per second away from the ground. A jump sets the same value.

Set the value once. The physics simulation takes it at its next step, and gravity, damping and collisions change it from there. While the object moves, the same property shows its current speed.

To hold an object at a speed, such as a character on a jetpack, set the value in every frame. Gravity then has almost no effect, because each frame replaces what gravity changed.

## 8. Knock a character down and get it up

A **ragdoll** is a character whose bones move as physics bodies, so that it falls and lies the way its limbs and the floor allow. The bodies and joints come from the mesh's **physics asset**, a `.physasset` file that names the mesh. Without a RagdollComponent, a mesh with a physics asset is always simulated. A **RagdollComponent** on the same object lets your game choose when.

Add the component to the character and set these properties.

| Property | What it does |
|---|---|
| Ragdoll | On, the character is a ragdoll. Off, it shows its animation. It starts off |
| Blend Weight | How much of what you see comes from physics: 1 is all of it, 0 is the animation |
| Full Body | Also lets go of the bones that the asset holds on the animation, such as the pelvis |
| Get Up Seconds | How long the character takes to blend back to its animation. 0 snaps |

A script or Blueprint on the character then does the following.

1. To knock the character down, call `set_ragdoll` with `true`. Each bone keeps the speed that the animation gave it, so a running character tumbles forwards. To throw it, also call `physics::radial_impulse` next to it.
2. Wait for as long as the character stays down.
3. The object stays where it was while the ragdoll falls. To get up where the character fell, move the object to `ragdoll_position`, and keep the object's own height.
4. Call `set_ragdoll` with `false`. To show the character standing up, also play a get-up Montage. The character blends from where it lay into the animation.

`get_ragdoll` tells you whether the ragdoll is on, and `set_blend_weight` changes the blend weight while the game runs. While the ragdoll is off, its bones have no colliders, so rays and projectiles cannot hit single limbs.

## 9. Drive and break a joint

A **joint** holds an object to another object, or to a fixed place in the world. A JointComponent of the kind **Hinge** or **Slider** can also have a **motor**, which moves the object for you. Use it for a door that opens, a lift or a wheel. Without a motor, the joint moves only when something pushes it.

| Property | What it does |
|---|---|
| Motor | Off, Velocity (hold a speed) or Position (go to a place and stay) |
| Motor Velocity | Degrees per second for a hinge, metres per second for a slider |
| Motor Position | Degrees for a hinge, from -180 to 180. Metres for a slider |
| Motor Strength | The most the motor pushes with, in newton metres for a hinge and newtons for a slider. It starts at 1000 |

A motor measures speed and position as the limits do, from the connected end relative to this object, along the axis. For a joint to the world, a positive value therefore moves your object the opposite way. If your door opens the wrong way, change the sign. A motor that is too weak for the weight it carries does not reach its target.

A script or Blueprint calls these actions on a reference to the JointComponent.

| Node | What it does |
|---|---|
| Drive Motor | Turns the motor on at a speed, with a strength |
| Move Motor | Turns the motor on toward a position, with a strength |
| Stop Motor | Turns the motor off |
| Break Joint | Lets go of the connected object |
| Reconnect Joint | Joins a broken joint again, whether a script or its Break Force broke it |
| Is Broken | Says whether the joint is broken |

Reconnecting pulls the two objects back into the position they were joined in. If they are far apart, they move there fast. **Break Joint** does not raise the `joint_broken` event, which reports only a joint that its Break Force broke.

## Reference

The table lists the physics components.

| Component | Use |
|---|---|
| RigidBodyComponent | Body Type Dynamic, Kinematic or Static; mass 0 derives mass from the colliders' density; gravity scale, damping, axis locks |
| ColliderComponent | Box, sphere, capsule, cylinder, cone, convex hull or triangle mesh; centre and rotation; **trigger** (reports overlaps, blocks nothing); layer; physics material |
| JointComponent | Fixed, hinge, slider, ball socket or spring; motors for hinges and sliders; a force at which it breaks |
| CharacterControllerComponent | A capsule that walks, with step height and slope limit, and pushes dynamic bodies it walks into |
| ForceFieldComponent | Pushes bodies in a volume |
| RagdollComponent | Turns a skeletal mesh's ragdoll on and off, and blends it back to its animation |

The capsule of a CharacterControllerComponent is centred on its object's origin. A character model usually has its origin at its feet, so it would be drawn half the capsule's height above the floor. Turn on **Feet At Origin** for such a model: the capsule then stands on the origin. Raise the camera's **eye_offset** by the same half height (0.9 m for the default capsule).

A **convex hull** is the smallest solid without hollows around a model, and a moving body can use it. A **triangle mesh** follows every face of the model and is meant for ground and walls that do not move under free physics. Both are made from what the object and the objects under it show. To use a simpler model instead, choose a `.mesh` file in **Mesh**.

You can put colliders on objects that are under another object. Each collider stays where you see its object, and moves when the parent moves. If the parent has a **RigidBodyComponent**, all the colliders under it become one body with it. This is how you build a table from a board and four legs: add the RigidBodyComponent to the table only, and a collider to each part.

You can also put a **RigidBodyComponent** on an object that is under another object, for example to keep all crates in one folder. The body starts where you see its object. When the parent moves during play, the **Body Type** decides what happens:

- A **Dynamic** body does not follow its parent. It falls, rolls and rests where physics takes it.
- A **Kinematic** or **Static** body moves with its parent. Use Kinematic for a turret on a tank or a sword in a hand. The body does not collide with the bodies it is under.

To let a character pick up a crate, set the crate's Body Type to Kinematic and put the crate under the hand. To drop the crate, take it out from under the hand and set Body Type back to Dynamic.

Characters and force fields can be under another object too, and both start where you see their object. When the parent moves during play, a character stays where it stands, unless it stands on something that moves. A force field moves and turns with its parent. To make a fan that blows the way it points, put the ForceFieldComponent on the fan or on an object under it.

A **collision layer** is the group that a collider belongs to. You set up collision layers in **Project Settings** under Physics.

## Known limits

- The first time a game uses a large mesh file for a collider, physics pauses while it reads the file.
