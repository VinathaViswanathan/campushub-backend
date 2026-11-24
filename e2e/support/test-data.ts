/**
 * Known data for E2E runs. The API process loads these resources on start and on every reset;
 * the specs refer to them by name. Pure data: safe to import from both the API launcher and specs.
 */

export interface E2EResource {
  name: string;
  type: 'ROOM' | 'EQUIPMENT' | 'LAB';
  location: string;
  isAvailable: boolean;
}

export const E2E_RESOURCES: readonly E2EResource[] = [
  { name: 'Study Room 302', type: 'ROOM', location: 'Library, Floor 3', isAvailable: true },
  { name: 'Conference Room B', type: 'ROOM', location: 'Student Center, Floor 2', isAvailable: true },
  { name: 'Projector #3', type: 'EQUIPMENT', location: 'IT Help Desk', isAvailable: true },
  { name: 'Robotics Lab', type: 'LAB', location: 'Engineering Building, Floor 3', isAvailable: true },
  { name: 'Chemistry Lab 2', type: 'LAB', location: 'Science Hall', isAvailable: false },
];

/** The student who uses the UI in every scenario (starts with no bookings). */
export const E2E_STUDENT = 'e2e-student';
/** A second student whose bookings are created through the API to set up conflicts. */
export const OTHER_STUDENT = 'other-student';

export const E2E_PORTS = {
  client: Number(process.env.E2E_CLIENT_PORT ?? 5174),
  api: Number(process.env.E2E_API_PORT ?? 3100),
  control: Number(process.env.E2E_CONTROL_PORT ?? 3101),
};
