<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    public function test_health_endpoint_returns_ok(): void
    {
        $response = $this->getJson('/api/health');

        $response->assertStatus(200)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 200,
                    'code' => 'HEALTH_OK',
                ],
                'data' => [
                    'service' => 'cakap-api',
                ],
                'errors' => null,
            ]);
    }

    public function test_unauthenticated_protected_route_returns_meta_error_401(): void
    {
        $response = $this->getJson('/api/sync/pull');

        $response->assertStatus(401)
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'http_status' => 401,
                    'code' => 'UNAUTHENTICATED',
                ],
                'data' => null,
            ]);
    }
}
