<?php

namespace Database\Factories;

use App\Models\Room;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Room>
 */
class RoomFactory extends Factory
{
    protected $model = Room::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = 'Kelas '.fake()->unique()->bothify('#-?');

        return [
            'slug' => Str::slug($name),
            'name' => $name,
            'layout_type' => 'classroom_grid',
            'capacity' => 40,
            'door_locked' => false,
            'is_active' => true,
        ];
    }
}
