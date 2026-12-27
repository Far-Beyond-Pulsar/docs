---
title: "Physics and Collisions"
description: "Make objects fall, collide and rest, and give surfaces friction and bounce"
category: "game-dev"
position: 30
icon: "Box"
lastUpdated: "2026-12-25"
---

# Physics and collisions

Physics is two components. A **ColliderComponent** gives an object a solid shape. A **RigidBodyComponent** makes it move under gravity and contacts. An object with a collider and no body stands still and others collide with it: that is what a floor is.

This guide drops a 1 m cube onto a floor.

**Before you start:** a level with a floor, an object that has a ColliderComponent. The pictures use a ground object named `Asphalt`: a cube at Position Y −0.5, scale 2 × 0.005 × 2, with a box collider of half extents 200, 0.5, 200.

## 1. Create a cube

Open **Create > Cube** in the Level Editor.

![The Create menu](/docs/assets/physics/01-create-cube.png)

## 2. Make it 1 m

The primitive cube mesh is 200 m at scale 1. Set **Scale** to 0.005 on X, Y and Z, and **Position Y** to 4.

![The cube scaled to one metre](/docs/assets/physics/02-cube-scaled.png)

## 3. Add a rigid body

Press **+** beside **Components** and search `rigid`. Pick **RigidBodyComponent**. The list also shows `RigidbodyComponent` (lower-case b) and `RigidBody2DComponent`; neither is the one used here.

![Searching for the component](/docs/assets/physics/03-add-component.png)

![RigidBodyComponent added](/docs/assets/physics/04-rigidbody-added.png)

## 4. Add a collider

Press **+** again and add **ColliderComponent**. Its default is a box with half extents 0.5, which matches the 1 m cube.

![Collider added](/docs/assets/physics/05-collider-added.png)

> **Object scale does not change a collider.** Set the collider's size in metres to match what you see.

## 5. Play

Press **Play in Editor**. The cube falls and rests with its centre at Y 0.5.

![The cube resting on the floor](/docs/assets/physics/06-play-cube-landed.png)

## 6. Friction and bounce

A collider's **Physics Material** names a `.physmat` file. Double-click one in the Files panel to open its editor: start from a preset, set **Friction**, **Restitution** (bounce) and **Density**, and watch the Bounce and Slope previews. Press **Save**.

![The physics material editor with asphalt](/docs/assets/physics/07-physics-material.png)

## Reference

| Component | Use |
|---|---|
| RigidBodyComponent | Body Type Dynamic, Kinematic or Static; mass 0 derives mass from the colliders' density; gravity scale, damping, axis locks |
| ColliderComponent | Box, sphere, capsule, cylinder or cone; centre and rotation; **trigger** (reports overlaps, blocks nothing); layer; physics material |
| JointComponent | Fixed, hinge, slider, ball socket or spring |
| CharacterControllerComponent | A capsule that walks, with step height and slope limit |
| ForceFieldComponent | Pushes bodies in a volume |

Collision layers are set up in **Project Settings** under Physics.

## Known limits

- Mesh colliders (convex hull and triangle mesh) are skipped.
- Object scale and parent transforms are ignored by bodies.
- The character controller does not push dynamic bodies.
