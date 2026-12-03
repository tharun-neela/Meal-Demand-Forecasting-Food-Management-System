import { Request, Response } from 'express';
import {
  addDishesToSlot,
  clearDayOrMealSlot,
  createHostelMenu,
  createWeekSchedule,
  deleteDishFromSlot,
  deleteHostelMenu,
  deleteWeekSchedule,
  getHostelMenuById,
  listAllHostelMenus,
  MenuServiceError,
  resetAllMenusToSeed,
  setSlotDishes,
  syncAllMenus,
  updateDishInSlot,
  updateHostelMenuMeta,
  updateWeekSchedule,
} from '../services/menuStore';
import { realtimeBus } from '../services/realtimeBus';

function handleControllerError(res: Response, error: unknown, fallbackMsg: string): void {
  if (error instanceof MenuServiceError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  console.error(fallbackMsg, error);
  res.status(500).json({ error: fallbackMsg });
}

export async function getMenus(_req: Request, res: Response): Promise<void> {
  try {
    const result = await listAllHostelMenus();
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to fetch mess menus');
  }
}

export async function getMenuByHostel(req: Request, res: Response): Promise<void> {
  try {
    const result = await getHostelMenuById(String(req.params.hostelId || ''));
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to fetch hostel menu');
  }
}

export async function createHostel(req: Request, res: Response): Promise<void> {
  try {
    const result = await createHostelMenu(req.body || {});
    realtimeBus.broadcast('menus', 'created');
    res.status(201).json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to create hostel menu');
  }
}

export async function patchHostel(req: Request, res: Response): Promise<void> {
  try {
    const hostelId = String(req.params.hostelId || '');
    const result = await updateHostelMenuMeta(hostelId, req.body || {});
    realtimeBus.broadcast('menus', 'updated', { hostelId });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to update hostel metadata');
  }
}

export async function removeHostel(req: Request, res: Response): Promise<void> {
  try {
    const hostelId = String(req.params.hostelId || '');
    const result = await deleteHostelMenu(hostelId);
    realtimeBus.broadcast('menus', 'deleted', { hostelId });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to delete hostel menu');
  }
}

export async function createWeek(req: Request, res: Response): Promise<void> {
  try {
    const hostelId = String(req.params.hostelId || req.body?.hostelId || '');
    const result = await createWeekSchedule(hostelId, req.body || {});
    realtimeBus.broadcast('menus', 'created', { hostelId });
    res.status(201).json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to create weekly menu schedule');
  }
}

export async function patchWeek(req: Request, res: Response): Promise<void> {
  try {
    const hostelId = String(req.params.hostelId || req.body?.hostelId || '');
    const weekId = String(req.params.weekId || req.body?.weekId || '');
    const result = await updateWeekSchedule(hostelId, weekId, req.body || {});
    realtimeBus.broadcast('menus', 'updated', { hostelId, weekId });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to update week details');
  }
}

export async function removeWeek(req: Request, res: Response): Promise<void> {
  try {
    const hostelId = String(req.params.hostelId || '');
    const weekId = String(req.params.weekId || '');
    const result = await deleteWeekSchedule(hostelId, weekId);
    realtimeBus.broadcast('menus', 'deleted', { hostelId, weekId });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to delete week schedule');
  }
}

export async function replaceMealSlot(req: Request, res: Response): Promise<void> {
  try {
    const { hostelId, weekId, day, mealType, dishes, updatedBy } = req.body || {};
    const result = await setSlotDishes(
      String(hostelId || ''),
      String(weekId || ''),
      String(day || ''),
      String(mealType || ''),
      dishes,
      updatedBy ? String(updatedBy) : undefined
    );
    realtimeBus.broadcast('menus', 'updated', { hostelId: String(hostelId || '') });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to update meal slot dishes');
  }
}

export async function addSlotDishes(req: Request, res: Response): Promise<void> {
  try {
    const { hostelId, weekId, day, mealType, dishes, updatedBy } = req.body || {};
    const result = await addDishesToSlot(
      String(hostelId || ''),
      String(weekId || ''),
      String(day || ''),
      String(mealType || ''),
      dishes,
      updatedBy ? String(updatedBy) : undefined
    );
    realtimeBus.broadcast('menus', 'updated', { hostelId: String(hostelId || '') });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to add dishes to meal slot');
  }
}

export async function editSlotDish(req: Request, res: Response): Promise<void> {
  try {
    const { hostelId, weekId, day, mealType, index, oldName, newName, updatedBy } = req.body || {};
    const result = await updateDishInSlot(
      String(hostelId || ''),
      String(weekId || ''),
      String(day || ''),
      String(mealType || ''),
      { index, oldName, newName, updatedBy }
    );
    realtimeBus.broadcast('menus', 'updated', { hostelId: String(hostelId || '') });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to edit dish in meal slot');
  }
}

export async function deleteSlotDish(req: Request, res: Response): Promise<void> {
  try {
    const { hostelId, weekId, day, mealType, index, dishName, updatedBy } = req.body || {};
    const result = await deleteDishFromSlot(
      String(hostelId || ''),
      String(weekId || ''),
      String(day || ''),
      String(mealType || ''),
      { index, dishName, updatedBy }
    );
    realtimeBus.broadcast('menus', 'updated', { hostelId: String(hostelId || '') });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to delete dish from meal slot');
  }
}

export async function clearDayOrMeal(req: Request, res: Response): Promise<void> {
  try {
    const { hostelId, weekId, day, mealType, updatedBy } = req.body || {};
    const result = await clearDayOrMealSlot(
      String(hostelId || ''),
      String(weekId || ''),
      String(day || ''),
      mealType ? String(mealType) : undefined,
      updatedBy ? String(updatedBy) : undefined
    );
    realtimeBus.broadcast('menus', 'updated', { hostelId: String(hostelId || '') });
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to clear day or meal slot');
  }
}

export async function syncMenus(req: Request, res: Response): Promise<void> {
  try {
    const menusPayload = req.body?.menus ?? req.body;
    const result = await syncAllMenus(menusPayload);
    realtimeBus.broadcast('menus', 'synced');
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to synchronize menus to database');
  }
}

export async function resetMenus(_req: Request, res: Response): Promise<void> {
  try {
    const result = await resetAllMenusToSeed();
    realtimeBus.broadcast('menus', 'updated');
    res.json(result);
  } catch (error) {
    handleControllerError(res, error, 'Failed to reset menus to seed data');
  }
}
