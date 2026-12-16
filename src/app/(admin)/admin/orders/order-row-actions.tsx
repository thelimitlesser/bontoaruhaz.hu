"use client";

import Link from "next/link";
import { Eye } from "lucide-react";
import { DeleteOrderButton } from "./delete-button";

interface OrderRowActionsProps {
    orderId: string;
    status: string;
    shippingMethod: string;
    trackingNumber: string | null;
}

export function OrderRowActions({
    orderId,
    status,
}: OrderRowActionsProps) {
    return (
        <div className="flex items-center justify-start gap-2">
            <Link
                href={`/admin/orders/${orderId}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gray-100 hover:bg-orange-50 text-gray-700 hover:text-[#FF5500] border border-gray-200/80 hover:border-orange-200 text-xs font-bold transition-all"
            >
                <Eye className="w-3.5 h-3.5" />
                <span>Részletek</span>
            </Link>

            {status === "CANCELLED" && (
                <DeleteOrderButton orderId={orderId} orderNumber={orderId} compact={true} />
            )}
        </div>
    );
}
