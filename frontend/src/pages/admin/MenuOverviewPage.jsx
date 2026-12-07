import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  FolderTree,
  Percent,
  Power,
  UtensilsCrossed,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../hooks/useAuth';
import { categoryService } from '../../services/categoryService';
import { menuService } from '../../services/menuService';
import { offerService } from '../../services/offerService';
import { extractApiError, formatCurrency } from '../../utils/formatters';

export function MenuOverviewPage() {
  const { restaurant } = useAuth();
  const [categories, setCategories] = useState([]);
  const [menuData, setMenuData] = useState({ items: [], summary: {} });
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!restaurant) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [cats, menu, offs] = await Promise.all([
          categoryService.listCategories(),
          menuService.listMenuItems({ limit: 6 }),
          offerService.listOffers(),
        ]);
        if (!active) return;
        setCategories(cats);
        setMenuData(menu);
        setOffers(offs);
      } catch (err) {
        if (active) setError(extractApiError(err, 'Failed to load menu overview.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [restaurant]);

  if (loading) return <PageLoader label="Loading menu overview..." />;

  const activeOffers = offers.filter((o) => o.isActive);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Menu Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Central view of your digital menu catalog, availability, and active promotions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/categories">
            <Button variant="secondary" size="sm">
              Categories
            </Button>
          </Link>
          <Link to="/admin/menu">
            <Button size="sm">
              Manage Food Items
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Food Categories"
          value={categories.length}
          subtitle={`${categories.filter((c) => c.isActive).length} active categories`}
          icon={FolderTree}
          accent="indigo"
        />
        <StatCard
          title="Total Food Items"
          value={menuData.summary?.totalItems ?? 0}
          subtitle={`${menuData.summary?.featuredCount ?? 0} featured dishes`}
          icon={UtensilsCrossed}
          accent="slate"
        />
        <StatCard
          title="Available Now"
          value={menuData.summary?.availableCount ?? 0}
          subtitle={`${menuData.summary?.unavailableCount ?? 0} unavailable/disabled`}
          icon={Power}
          accent="emerald"
        />
        <StatCard
          title="Active Offers"
          value={activeOffers.length}
          subtitle={`${offers.length} total configured deals`}
          icon={Percent}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent Food Items"
            action={
              <Link to="/admin/menu">
                <Button variant="ghost" size="sm">
                  View All
                </Button>
              </Link>
            }
          />
          <CardBody>
            {menuData.items.length === 0 ? (
              <p className="text-sm text-slate-500">
                No food items added yet. Start by creating a category and adding dishes.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {menuData.items.map((item) => (
                  <div key={item._id} className="flex items-center justify-between py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.categoryId?.name || 'Uncategorized'} · {item.kitchenStationId}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-semibold text-slate-900">
                        {formatCurrency(
                          item.discountedPrice ?? item.price,
                          restaurant?.currency
                        )}
                      </span>
                      <Badge
                        variant={item.availability?.status === 'available' ? 'emerald' : 'rose'}
                      >
                        {item.availability?.status || 'available'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Categories Breakdown"
            action={
              <Link to="/admin/categories">
                <Button variant="ghost" size="sm">
                  Manage
                </Button>
              </Link>
            }
          />
          <CardBody>
            {categories.length === 0 ? (
              <p className="text-sm text-slate-500">No categories configured yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {categories.map((cat) => (
                  <div key={cat._id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{cat.name}</p>
                      <p className="text-xs text-slate-500">Order #{cat.displayOrder}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="slate">{cat.itemCount || 0} items</Badge>
                      <Badge variant={cat.isActive ? 'emerald' : 'rose'}>
                        {cat.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
