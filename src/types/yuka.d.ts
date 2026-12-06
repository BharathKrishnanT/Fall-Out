declare module 'yuka' {
  export class Vector3 {
    x: number;
    y: number;
    z: number;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    length(): number;
    squaredLength(): number;
  }

  export class GameEntity {
    position: Vector3;
    boundingRadius: number;
    constructor();
  }

  export class SteeringBehavior {
    active: boolean;
    weight: number;
  }

  export class SeekBehavior extends SteeringBehavior {
    target: Vector3;
    constructor(target?: Vector3);
  }

  export class WanderBehavior extends SteeringBehavior {
    constructor(radius?: number, distance?: number, jitter?: number);
  }

  export class ObstacleAvoidanceBehavior extends SteeringBehavior {
    dBoxMinLength: number;
    constructor(obstacles?: GameEntity[]);
  }

  export class SteeringManager {
    add(behavior: SteeringBehavior): this;
  }

  export class Vehicle extends GameEntity {
    velocity: Vector3;
    maxSpeed: number;
    maxForce: number;
    steering: SteeringManager;
    constructor();
  }

  export class EntityManager {
    add(entity: GameEntity): this;
    update(delta: number): this;
  }
}
